<?php

namespace Tests\Feature\Settings;

use App\View\EmailBrand;
use Tests\TestCase;

class EmailLogoTest extends TestCase
{
    private function png(int $width, int $height): string
    {
        $image = imagecreatetruecolor($width, $height);
        imagealphablending($image, false);
        imagesavealpha($image, true);
        imagefill($image, 0, 0, imagecolorallocatealpha($image, 0, 0, 0, 127));
        imagefilledrectangle($image, 10, 10, (int) ($width / 2), (int) ($height / 2), imagecolorallocate($image, 30, 60, 200));

        $path = tempnam(sys_get_temp_dir(), 'logo').'.png';
        imagepng($image, $path);

        return $path;
    }

    public function test_a_large_logo_is_sent_as_a_small_copy_that_keeps_its_transparency()
    {
        $original = $this->png(2116, 608);

        $copy = EmailBrand::emailCopy($original);

        $this->assertNotSame($original, $copy);
        [$width, $height] = getimagesize($copy);
        $this->assertSame([EmailBrand::EMAIL_LOGO_HEIGHT, 418], [$height, $width]);
        $this->assertLessThan(filesize($original), filesize($copy));

        // The corner was transparent and still is.
        $alpha = (imagecolorat(imagecreatefrompng($copy), 0, 0) >> 24) & 0x7F;
        $this->assertSame(127, $alpha);

        // Made once: the second call returns the same file.
        $this->assertSame($copy, EmailBrand::emailCopy($original));

        unlink($copy);
    }

    public function test_a_small_logo_is_sent_as_it_is()
    {
        $original = $this->png(200, 60);

        $this->assertSame($original, EmailBrand::emailCopy($original));
    }
}
