<?php

use App\Http\Controllers\BrandStudio\BrandStudioController;
use App\Http\Controllers\BrandStudio\BrandStudioSettingsController;
use App\Http\Controllers\BrandStudio\DigitalCardController;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

/*
 * Brand Studio. Everyone signed in makes their own items; brand_studio.manage
 * (checked in the controller) makes them for anyone. The digital card is public.
 */
Route::middleware(['auth'])->prefix('brand-studio')->name('brand-studio.')->group(function () {
    Route::redirect('/', '/brand-studio/profile')->name('index');

    // Local only: every template drawn with the reference sample data, beside
    // the pack's reference previews, to check the renderer against them.
    if (app()->environment('local', 'testing')) {
        Route::get('check', fn () => Inertia::render('brand-studio/check'))->name('check');
        Route::get('reference/{file}', function (string $file) {
            $path = resource_path('brand-studio/reference-previews/'.basename($file));
            abort_unless(File::exists($path), 404);

            return response()->file($path);
        })->name('reference');
    }

    Route::get('signatory.png', [BrandStudioController::class, 'signature'])->name('signatory');
    Route::post('bulk', [BrandStudioController::class, 'bulk'])->middleware('can:brand_studio.manage')->name('bulk');
    Route::post('settings', [BrandStudioSettingsController::class, 'update'])->middleware('can:brand_studio.manage')->name('settings.update');

    Route::put('employees/{employee}/details', [BrandStudioController::class, 'updateDetails'])->name('details');
    Route::post('employees/{employee}/photo', [BrandStudioController::class, 'storePhoto'])->name('photo.store');
    Route::get('employees/{employee}/photo', [BrandStudioController::class, 'photo'])->name('photo');
    Route::put('employees/{employee}/photo-position', [BrandStudioController::class, 'savePhotoPosition'])->name('photo.position');

    Route::get('{tab}', [BrandStudioController::class, 'show'])->whereIn('tab', BrandStudioController::TABS)->name('show');
});

Route::middleware('throttle:60,1')->prefix('card/{slug}')->name('card.')->where(['slug' => '[a-z0-9-]+'])->group(function () {
    Route::get('/', [DigitalCardController::class, 'show'])->name('show');
    Route::get('photo', [DigitalCardController::class, 'photo'])->name('photo');
    Route::get('contact.vcf', [DigitalCardController::class, 'vcard'])->name('vcard');
});
