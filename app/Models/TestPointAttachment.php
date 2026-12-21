<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

class TestPointAttachment extends Model
{
    /** Kilobytes, as the `max` rule counts them: 2 MB. */
    public const MAX_KB = 2048;

    /** Raster images only: no video, no PDF, and no SVG, which can carry script. */
    public const MIMES = ['jpg', 'jpeg', 'png', 'webp', 'gif'];

    /** Per testing point, so a page of evidence stays a page. */
    public const MAX_PER_POINT = 20;

    /**
     * The checks every upload of evidence passes, wherever it comes in: the
     * bug's own page or the Report-a-bug form. `$room` is how many more
     * images the point can take.
     *
     * @return array{rules: array<string, array<int, string>>, messages: array<string, string>}
     */
    public static function uploadRules(int $room, bool $required = true): array
    {
        return [
            'rules' => [
                'images' => [$required ? 'required' : 'nullable', 'array', ...($required ? ['min:1'] : []), 'max:'.max(1, $room)],
                // `image` refuses SVG by default; `mimes` pins the formats; video never passes either.
                'images.*' => ['file', 'image', 'mimes:'.implode(',', self::MIMES), 'max:'.self::MAX_KB],
            ],
            'messages' => [
                'images.max' => $room <= 0
                    ? 'This testing point already has '.self::MAX_PER_POINT.' images. Remove some first.'
                    : "You can add {$room} more image(s) to this testing point.",
                'images.*.image' => 'Only images can be attached — no videos or documents.',
                'images.*.mimes' => 'Use JPG, PNG, WebP or GIF.',
                'images.*.max' => 'Each image must be 2 MB or smaller.',
            ],
        ];
    }

    protected $fillable = ['file_path', 'original_name', 'mime_type', 'size', 'uploaded_by'];

    protected function casts(): array
    {
        return ['size' => 'integer'];
    }

    protected static function booted(): void
    {
        static::deleted(fn (TestPointAttachment $attachment) => Storage::disk(EmployeeDocument::DISK)->delete($attachment->file_path));
    }

    public function testPoint(): BelongsTo
    {
        return $this->belongsTo(TestPoint::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
