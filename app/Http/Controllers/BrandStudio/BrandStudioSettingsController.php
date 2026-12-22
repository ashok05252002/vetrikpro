<?php

namespace App\Http\Controllers\BrandStudio;

use App\Http\Controllers\Controller;
use App\Support\BrandStudio;
use App\Support\Settings;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** Brand Studio settings: the signatory image, the default look, templates on or off. */
class BrandStudioSettingsController extends Controller
{
    public function update(Request $request, Settings $settings): RedirectResponse
    {
        $data = $request->validate([
            'default_variant' => ['required', Rule::in(['dark', 'light'])],
            'disabled_templates' => ['nullable', 'array'],
            'disabled_templates.*' => [Rule::in(BrandStudio::templateIds())],
            'signature' => ['nullable', 'file', 'max:2048', 'mimes:png'],
            'remove_signature' => ['boolean'],
        ]);

        $values = [
            'brand.default_variant' => $data['default_variant'],
            'brand.disabled_templates' => array_values($data['disabled_templates'] ?? []),
        ];

        $old = (string) $settings->get('brand.signature');
        $touchesSignature = $request->hasFile('signature') || $request->boolean('remove_signature');

        // The signatory image is set by an administrator only (organisation settings).
        abort_if($touchesSignature && ! $request->user()->can('settings.edit'), 403, 'Only an administrator can change the signatory image.');

        if ($request->hasFile('signature')) {
            $values['brand.signature'] = $request->file('signature')->storeAs('brand', 'signature-'.Str::random(16).'.png', 'local');
        } elseif ($request->boolean('remove_signature')) {
            $values['brand.signature'] = '';
        }

        if (array_key_exists('brand.signature', $values) && $old !== '') {
            Storage::disk('local')->delete($old);
        }

        $settings->set($values);

        return back()->with('success', 'Brand Studio settings saved.');
    }
}
