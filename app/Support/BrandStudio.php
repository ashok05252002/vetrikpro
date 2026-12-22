<?php

namespace App\Support;

use App\Models\Employee;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\File;

/**
 * Brand Studio: what the templates in public/brand-assets/manifest.json are
 * filled with. The layouts live in the manifest and are drawn in the browser;
 * this class only gathers the data, from the records the app already holds.
 */
final class BrandStudio
{
    public const ASSET_DIR = 'brand-assets';

    /** Personal details the public card can show; each is off unless chosen. */
    public const CARD_FIELDS = ['phone', 'whatsapp', 'email'];

    public const CARD_DEFAULTS = ['phone' => false, 'whatsapp' => false, 'email' => true];

    public const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

    /** @return array<string, mixed> */
    public static function manifest(): array
    {
        static $manifest = null;

        return $manifest ??= json_decode(File::get(public_path(self::ASSET_DIR.'/manifest.json')), true);
    }

    /** @return list<string> Template ids drawn from the manifest. */
    public static function templateIds(): array
    {
        return collect(self::manifest()['templates'])->pluck('id')->all();
    }

    /**
     * Company details: the Configuration hub's settings first, the brand pack's
     * values only where a setting is still empty.
     *
     * @return array{name: string, website: string, phone: string, email: string, address: string}
     */
    public static function company(): array
    {
        $settings = app(Settings::class);
        $pack = self::manifest()['brand']['company'];
        $pick = fn (string $key, string $fallback) => trim((string) $settings->get($key)) ?: $fallback;

        return [
            'name' => $pick('company.legal_name', $pack['name']),
            'website' => $pick('company.website', $pack['website']),
            'phone' => $pick('company.phone', $pack['phone']),
            'email' => $pick('company.email', $pack['email']),
            'address' => $pick('company.address', $pack['address']),
        ];
    }

    /** "+91 98765 43210" -> "+919876543210"; a bare 10-digit number is taken as Indian. */
    public static function phoneDigits(?string $phone): string
    {
        $digits = preg_replace('/\D+/', '', (string) $phone);

        if ($digits === '') {
            return '';
        }

        if (strlen($digits) === 10) {
            $digits = '91'.$digits;
        } elseif (strlen($digits) === 11 && str_starts_with($digits, '0')) {
            $digits = '91'.substr($digits, 1);
        }

        return '+'.$digits;
    }

    public static function websiteUrl(string $website): string
    {
        return preg_match('#^https?://#i', $website) ? $website : 'https://'.$website;
    }

    /**
     * The saved photo position, cleaned: zoom 1–5, pan within ±5 radii.
     *
     * @return array{zoom: float, dx: float, dy: float}
     */
    public static function photoAdjust(mixed $value): array
    {
        $value = is_array($value) ? $value : [];
        $clamp = fn (mixed $n, float $min, float $max, float $default) => is_numeric($n) ? max($min, min($max, (float) $n)) : $default;

        return [
            'zoom' => $clamp($value['zoom'] ?? null, 1, 5, 1),
            'dx' => $clamp($value['dx'] ?? null, -5, 5, 0),
            'dy' => $clamp($value['dy'] ?? null, -5, 5, 0),
        ];
    }

    /**
     * Inline CSS that puts the photo inside the public card's circle exactly
     * where Brand Studio draws it (engine.ts photoPlacement): zoom 1 = the
     * photo, at its own shape, just covers the circle; the pan is in radii
     * and clamped so the circle stays covered. Sizes and offsets are in % of
     * the circle, so the CSS does not depend on the circle's pixel size.
     * Null when the photo's size is unknown: the card then shows it centred.
     *
     * @param  array{zoom: float, dx: float, dy: float}  $adjust
     */
    public static function cardPhotoStyle(int $width, int $height, array $adjust): ?string
    {
        if ($width <= 0 || $height <= 0) {
            return null;
        }

        // In units of the circle's diameter: r = 0.5.
        $scale = max(1 / $width, 1 / $height) * max(1, $adjust['zoom']);
        $w = $width * $scale;
        $h = $height * $scale;
        $dx = max(-($w - 1), min($w - 1, $adjust['dx']));
        $dy = max(-($h - 1), min($h - 1, $adjust['dy']));
        $pct = fn (float $n) => round($n * 100, 3).'%';

        return 'left: '.$pct(0.5 + $dx * 0.5 - $w / 2).'; top: '.$pct(0.5 + $dy * 0.5 - $h / 2)
            .'; width: '.$pct($w).'; height: '.$pct($h);
    }

    /** @return array<string, bool> */
    public static function cardVisibility(Employee $employee): array
    {
        return array_merge(self::CARD_DEFAULTS, array_intersect_key((array) $employee->card_public, self::CARD_DEFAULTS));
    }

    private static function date(mixed $value): string
    {
        return $value ? Carbon::parse($value)->format('d M Y') : '';
    }

    /**
     * Everything a template can be filled with, for one employee. Field names
     * are the manifest's.
     *
     * @return array<string, mixed>
     */
    public static function fieldsFor(Employee $employee): array
    {
        $employee->loadMissing(['user:id,name,email,is_active', 'designation:id,name']);

        $emergency = collect([$employee->emergency_contact_name, $employee->emergency_contact_phone])
            ->map(fn ($part) => trim((string) $part))->filter()->implode(' · ');

        return [
            'employeeId' => $employee->id,
            'fullName' => (string) $employee->user?->name,
            'designation' => (string) $employee->designation?->name,
            'employeeCode' => (string) $employee->employee_code,
            'bloodGroup' => (string) $employee->blood_group,
            'phone' => (string) $employee->phone,
            'phoneDigits' => self::phoneDigits($employee->phone),
            'email' => (string) $employee->user?->email,
            'emergencyContact' => $emergency,
            'dateOfJoining' => self::date($employee->date_of_joining),
            'validTill' => self::date($employee->id_valid_till),
            'cardUrl' => route('card.show', $employee->cardSlug()),
            'photoAdjust' => self::photoAdjust($employee->photo_adjust),
            'photoUrl' => $employee->photo_path ? route('brand-studio.photo', [$employee, 'v' => substr(md5($employee->photo_path), 0, 8)]) : null,
            // Raw values for the details form.
            'details' => [
                'blood_group' => $employee->blood_group,
                'emergency_contact_name' => $employee->emergency_contact_name,
                'emergency_contact_phone' => $employee->emergency_contact_phone,
                'id_valid_till' => $employee->id_valid_till?->format('Y-m-d'),
                'card_public' => self::cardVisibility($employee),
            ],
            'active' => $employee->isActiveStaff(),
        ];
    }

    /**
     * The Downloads tab: the manifest's folders and the files in each.
     *
     * @return list<array{folder: string, label: string, files: list<array{name: string, url: string, size: int, image: bool}>}>
     */
    public static function downloads(): array
    {
        return collect(self::manifest()['downloads']['folders'] ?? [])
            ->map(function (string $folder) {
                $dir = public_path(self::ASSET_DIR.'/'.$folder);
                $files = File::isDirectory($dir) ? File::files($dir) : [];

                return [
                    'folder' => $folder,
                    'label' => ucfirst(str_replace('-', ' ', basename($folder))),
                    'files' => collect($files)
                        ->reject(fn ($file) => str_starts_with($file->getFilename(), '.'))
                        ->sortBy(fn ($file) => $file->getFilename())
                        ->map(fn ($file) => [
                            'name' => $file->getFilename(),
                            'url' => '/'.self::ASSET_DIR.'/'.$folder.'/'.rawurlencode($file->getFilename()),
                            'size' => $file->getSize(),
                            'image' => in_array(strtolower($file->getExtension()), ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'], true),
                        ])
                        ->values()
                        ->all(),
                ];
            })
            ->values()
            ->all();
    }
}
