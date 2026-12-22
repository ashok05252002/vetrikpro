<?php

namespace App\Http\Controllers\BrandStudio;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Support\BrandStudio;
use App\Support\Settings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Brand Studio: everyone makes their own branded items; a holder of
 * brand_studio.manage may make them for anyone. The images are drawn in the
 * browser from the manifest, so nothing generated is stored here.
 */
class BrandStudioController extends Controller
{
    public const TABS = ['profile', 'signature', 'id-card', 'posts', 'card', 'downloads', 'settings'];

    public const PHOTO_MAX_KB = 10240;

    private const ADJUST_RULES = [
        'adjust' => ['nullable', 'array'],
        'adjust.zoom' => ['nullable', 'numeric', 'between:1,5'],
        'adjust.dx' => ['nullable', 'numeric', 'between:-5,5'],
        'adjust.dy' => ['nullable', 'numeric', 'between:-5,5'],
    ];

    public function show(Request $request, string $tab): Response
    {
        $user = $request->user();
        $canManage = $user->can('brand_studio.manage');

        abort_if($tab === 'settings' && ! $canManage, 403);

        $subject = $user->employee;

        if ($canManage && $request->filled('employee')) {
            $subject = Employee::query()->findOrFail($request->integer('employee'));
        }

        $settings = app(Settings::class);

        return Inertia::render('brand-studio/index', [
            'tab' => $tab,
            'subject' => $subject ? BrandStudio::fieldsFor($subject) : null,
            'isSelf' => $subject !== null && $subject->id === $user->employee?->id,
            'canManage' => $canManage,
            'employees' => $canManage
                ? Employee::query()->current()->with('user:id,name')->get(['id', 'user_id', 'employee_code'])
                    ->map(fn (Employee $e) => ['id' => $e->id, 'name' => (string) $e->user?->name, 'code' => (string) $e->employee_code])
                    ->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)->values()
                : [],
            'brand' => [
                'assetBase' => '/'.BrandStudio::ASSET_DIR.'/',
                'appUrl' => rtrim((string) config('app.url'), '/'),
                'company' => BrandStudio::company(),
                'defaultVariant' => $settings->get('brand.default_variant') === 'light' ? 'light' : 'dark',
                'disabledTemplates' => array_values((array) $settings->get('brand.disabled_templates')),
                // The signatory image is the administrator's to set, not HR's.
                'canEditSignature' => $user->can('settings.edit'),
                'signatureUrl' => $settings->get('brand.signature') ? route('brand-studio.signatory', ['v' => substr(md5((string) $settings->get('brand.signature')), 0, 8)]) : null,
                'bloodGroups' => BrandStudio::BLOOD_GROUPS,
                'photoMaxKb' => self::PHOTO_MAX_KB,
            ],
            'downloads' => $tab === 'downloads' ? BrandStudio::downloads() : [],
            'templates' => $tab === 'settings' ? collect(BrandStudio::manifest()['templates'])->map(fn ($t) => ['id' => $t['id'], 'name' => $t['name']])->values() : [],
        ]);
    }

    /** Fill-in data for several people at once, for a batch of ID cards. */
    public function bulk(Request $request): JsonResponse
    {
        $ids = $request->validate(['ids' => ['required', 'array', 'max:200'], 'ids.*' => ['integer']])['ids'];

        return response()->json(
            Employee::query()->whereIn('id', $ids)->get()->map(fn (Employee $e) => BrandStudio::fieldsFor($e))->values()
        );
    }

    public function updateDetails(Request $request, Employee $employee): RedirectResponse
    {
        $this->authorizeFor($request, $employee);

        $data = $request->validate([
            'blood_group' => ['nullable', Rule::in(BrandStudio::BLOOD_GROUPS)],
            'emergency_contact_name' => ['nullable', 'string', 'max:80'],
            'emergency_contact_phone' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+()\-\s]*$/'],
            'id_valid_till' => ['nullable', 'date'],
            'card_public' => ['nullable', 'array'],
            'card_public.*' => ['boolean'],
        ]);

        $data['card_public'] = array_merge(
            BrandStudio::CARD_DEFAULTS,
            array_intersect_key(array_map('boolval', $data['card_public'] ?? []), BrandStudio::CARD_DEFAULTS),
        );

        $employee->forceFill($data)->save();

        return back()->with('success', 'Details saved.');
    }

    /** Save a photo as the person's HRMS photo (only when they say so). */
    public function storePhoto(Request $request, Employee $employee): RedirectResponse
    {
        $this->authorizeFor($request, $employee);

        $request->validate([
            'photo' => ['required', 'file', 'max:'.self::PHOTO_MAX_KB, 'mimes:jpg,jpeg,png,webp', 'dimensions:min_width=200,min_height=200'],
            ...self::ADJUST_RULES,
        ]);

        $file = $request->file('photo');
        $path = $file->storeAs('brand/photos/'.$employee->id, Str::random(32).'.'.$file->guessExtension(), Employee::PHOTO_DISK);

        $employee->deletePhoto();
        $employee->forceFill(['photo_path' => $path, 'photo_adjust' => BrandStudio::photoAdjust($request->input('adjust'))])->save();

        return back()->with('success', 'Profile photo updated.');
    }

    /** Keep where the saved photo sits in the circle, for every template and the public card. */
    public function savePhotoPosition(Request $request, Employee $employee): RedirectResponse
    {
        $this->authorizeFor($request, $employee);
        abort_unless($employee->photo_path, 422, 'There is no saved photo to position.');

        $request->validate(self::ADJUST_RULES);
        $employee->forceFill(['photo_adjust' => BrandStudio::photoAdjust($request->input('adjust'))])->save();

        return back()->with('success', 'Photo position saved.');
    }

    public function photo(Request $request, Employee $employee): StreamedResponse
    {
        $this->authorizeFor($request, $employee);
        abort_unless($employee->photo_path && Storage::disk(Employee::PHOTO_DISK)->exists($employee->photo_path), 404);

        return Storage::disk(Employee::PHOTO_DISK)->response($employee->photo_path, null, ['Cache-Control' => 'private, max-age=86400']);
    }

    public function signature(): StreamedResponse
    {
        $path = (string) app(Settings::class)->get('brand.signature');
        abort_unless($path !== '' && Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->response($path, null, ['Cache-Control' => 'private, max-age=86400']);
    }

    private function authorizeFor(Request $request, Employee $employee): void
    {
        $user = $request->user();

        abort_unless($user->employee?->id === $employee->id || $user->can('brand_studio.manage'), 403);
    }
}
