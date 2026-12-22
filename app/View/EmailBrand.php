<?php

namespace App\View;

use App\Support\Settings;
use Illuminate\View\View;

/**
 * Gives every email view the organisation's branding: name, address,
 * contact line, and the logo as a file path to embed.
 *
 * The logo is embedded in the message (a CID attachment) rather than linked:
 * a link to this server would not load for anyone outside it, and many mail
 * clients block remote images by default anyway.
 *
 * The uploaded logo can be large (a 2000-pixel PNG is common), and the email
 * shows it 40 pixels tall, so emails carry a small copy instead: 120 pixels
 * tall, sharp on high-density screens, made once and remade when the logo
 * changes.
 */
class EmailBrand
{
    /** Height of the email copy: three times the 40 pixels it is shown at. */
    public const EMAIL_LOGO_HEIGHT = 120;

    public function __construct(private readonly Settings $settings) {}

    public function compose(View $view): void
    {
        $s = $this->settings;
        $logo = (string) $s->get('company.logo');
        $path = $logo !== '' ? public_path('uploads/'.ltrim($logo, '/')) : null;

        $view->with('brand', [
            'name' => (string) $s->get('company.name'),
            'legal_name' => (string) ($s->get('company.legal_name') ?: $s->get('company.name')),
            'address' => (string) $s->get('company.address'),
            'contact' => collect([$s->get('company.phone'), $s->get('company.email'), $s->get('company.website')])->filter()->implode('  ·  '),
            'logo_path' => $path && is_file($path) && ! str_ends_with($path, '.svg') ? self::emailCopy($path) : null,
            'app_url' => config('app.url'),
        ]);
    }

    /**
     * The small copy of the logo for emails, or the original when it is
     * already small or cannot be read as an image.
     */
    public static function emailCopy(string $path): string
    {
        $size = @getimagesize($path);

        if (! $size || $size[1] <= self::EMAIL_LOGO_HEIGHT || ! function_exists('imagecreatefromstring')) {
            return $path;
        }

        // Named after the file and its last change, so a new logo gets a new copy.
        $copy = storage_path('app/email-logo/'.md5($path.'|'.filemtime($path)).'.png');

        if (is_file($copy)) {
            return $copy;
        }

        $source = @imagecreatefromstring((string) file_get_contents($path));

        if ($source === false) {
            return $path;
        }

        $width = (int) max(1, round($size[0] * self::EMAIL_LOGO_HEIGHT / $size[1]));
        $small = imagecreatetruecolor($width, self::EMAIL_LOGO_HEIGHT);

        // Keep transparent backgrounds transparent.
        imagealphablending($small, false);
        imagesavealpha($small, true);
        imagefill($small, 0, 0, imagecolorallocatealpha($small, 0, 0, 0, 127));
        imagecopyresampled($small, $source, 0, 0, 0, 0, $width, self::EMAIL_LOGO_HEIGHT, $size[0], $size[1]);

        if (! is_dir(dirname($copy))) {
            @mkdir(dirname($copy), 0775, true);
        }

        $saved = @imagepng($small, $copy, 9);

        return $saved && is_file($copy) ? $copy : $path;
    }
}
