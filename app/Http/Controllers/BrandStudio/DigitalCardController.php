<?php

namespace App\Http\Controllers\BrandStudio;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Support\BrandStudio;
use Illuminate\Contracts\View\View;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * The public digital visiting card at /card/{slug}: no login, so it shows
 * only what the person chose to make public, and nothing at all about
 * someone who has left.
 */
class DigitalCardController extends Controller
{
    public function show(string $slug): View
    {
        $employee = $this->find($slug);
        $company = BrandStudio::company();

        if (! $employee->isActiveStaff()) {
            return view('brand-studio.card-gone', ['company' => $company]);
        }

        $fields = BrandStudio::fieldsFor($employee);

        return view('brand-studio.card', [
            'slug' => $slug,
            'company' => $company,
            'person' => $this->publicPerson($employee, $fields),
            'photoUrl' => $employee->photo_path ? route('card.photo', [$slug, 'v' => substr(md5($employee->photo_path), 0, 8)]) : null,
            'cardUrl' => $fields['cardUrl'],
            'photoStyle' => $this->photoStyle($employee, $fields['photoAdjust']),
        ]);
    }

    /**
     * The photo's place in the card's circle. Needs the photo's real shape:
     * a portrait or landscape photo pans inside the circle, which a square
     * crop (object-fit) cannot show.
     *
     * @param  array{zoom: float, dx: float, dy: float}  $adjust
     */
    private function photoStyle(Employee $employee, array $adjust): ?string
    {
        $disk = Storage::disk(Employee::PHOTO_DISK);
        if (! $employee->photo_path || ! $disk->exists($employee->photo_path)) {
            return null;
        }

        $size = @getimagesize($disk->path($employee->photo_path));

        return $size ? BrandStudio::cardPhotoStyle((int) $size[0], (int) $size[1], $adjust) : null;
    }

    public function photo(string $slug): StreamedResponse
    {
        $employee = $this->find($slug);
        abort_unless($employee->isActiveStaff() && $employee->photo_path && Storage::disk(Employee::PHOTO_DISK)->exists($employee->photo_path), 404);

        return Storage::disk(Employee::PHOTO_DISK)->response($employee->photo_path, null, ['Cache-Control' => 'public, max-age=86400']);
    }

    public function vcard(string $slug): Response
    {
        $employee = $this->find($slug);
        abort_unless($employee->isActiveStaff(), 404);

        $company = BrandStudio::company();
        $person = $this->publicPerson($employee, BrandStudio::fieldsFor($employee));
        $esc = fn (string $value) => str_replace(['\\', "\n", ',', ';'], ['\\\\', '\\n', '\\,', '\\;'], $value);

        $parts = preg_split('/\s+/', trim($person['name'])) ?: [];
        $last = count($parts) > 1 ? array_pop($parts) : '';

        $lines = [
            'BEGIN:VCARD',
            'VERSION:3.0',
            'N:'.$esc($last).';'.$esc(implode(' ', $parts)).';;;',
            'FN:'.$esc($person['name']),
            'ORG:'.$esc($company['name']),
            $person['designation'] !== '' ? 'TITLE:'.$esc($person['designation']) : null,
            $person['phone'] ? 'TEL;TYPE=CELL,VOICE:'.$person['phoneDigits'] : null,
            'TEL;TYPE=WORK,VOICE:'.BrandStudio::phoneDigits($company['phone']),
            $person['email'] ? 'EMAIL;TYPE=INTERNET,WORK:'.$person['email'] : null,
            'URL:'.BrandStudio::websiteUrl($company['website']),
            'ADR;TYPE=WORK:;;'.$esc($company['address']).';;;;',
            'END:VCARD',
        ];

        $body = implode("\r\n", array_filter($lines))."\r\n";
        $file = str($person['name'])->slug()->append('.vcf');

        return response($body, 200, [
            'Content-Type' => 'text/vcard; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="'.$file.'"',
        ]);
    }

    private function find(string $slug): Employee
    {
        return Employee::query()->where('card_slug', $slug)->with(['user:id,name,email,is_active', 'designation:id,name'])->firstOrFail();
    }

    /**
     * Only what the card may show: personal phone and WhatsApp only if the
     * person turned them on.
     *
     * @param  array<string, mixed>  $fields
     * @return array{name: string, designation: string, phone: ?string, phoneDigits: string, whatsapp: ?string, email: ?string}
     */
    private function publicPerson(Employee $employee, array $fields): array
    {
        $show = BrandStudio::cardVisibility($employee);
        $hasPhone = $fields['phoneDigits'] !== '';

        return [
            'name' => $fields['fullName'],
            'designation' => $fields['designation'],
            'phone' => $show['phone'] && $hasPhone ? $fields['phone'] : null,
            'phoneDigits' => $show['phone'] && $hasPhone ? $fields['phoneDigits'] : '',
            'whatsapp' => $show['whatsapp'] && $hasPhone ? ltrim($fields['phoneDigits'], '+') : null,
            'email' => $show['email'] && $fields['email'] !== '' ? $fields['email'] : null,
        ];
    }
}
