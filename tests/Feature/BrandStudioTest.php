<?php

namespace Tests\Feature;

use App\Models\Employee;
use App\Models\User;
use App\Support\BrandStudio;
use App\Support\Settings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class BrandStudioTest extends TestCase
{
    use RefreshDatabase;

    private function employeeUser(array $employee = []): User
    {
        $user = User::factory()->withRole('employee')->create(['name' => 'Maria Peter Rufin M']);
        Employee::factory()->create(['user_id' => $user->id, 'phone' => '98765 43210', ...$employee]);

        return $user->fresh();
    }

    public function test_hr_role_holds_the_manage_permission_and_employees_do_not()
    {
        $this->assertTrue(User::factory()->hr()->create()->can('brand_studio.manage'));
        $this->assertFalse($this->employeeUser()->can('brand_studio.manage'));
    }

    public function test_an_employee_sees_their_own_data_filled_from_the_record()
    {
        $user = $this->employeeUser(['employee_code' => 'EMP-0042', 'date_of_joining' => '2026-12-10']);

        $this->actingAs($user)->get(route('brand-studio.show', 'id-card'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('brand-studio/index')
                ->where('isSelf', true)
                ->where('canManage', false)
                ->where('subject.fullName', 'Maria Peter Rufin M')
                ->where('subject.employeeCode', 'EMP-0042')
                ->where('subject.dateOfJoining', '10 Dec 2026')
                ->where('subject.phoneDigits', '+919876543210')
                ->where('employees', []));

        $this->assertNotNull($user->employee->fresh()->card_slug);
    }

    public function test_an_employee_cannot_pick_someone_else_or_edit_or_see_their_photo()
    {
        $user = $this->employeeUser();
        $other = Employee::factory()->create(['photo_path' => 'brand/photos/x.jpg']);

        // The employee parameter is ignored without the permission.
        $this->actingAs($user)->get(route('brand-studio.show', ['tab' => 'profile', 'employee' => $other->id]))
            ->assertInertia(fn (Assert $page) => $page->where('subject.employeeId', $user->employee->id));

        $this->actingAs($user)->put(route('brand-studio.details', $other), ['blood_group' => 'O+'])->assertForbidden();
        $this->actingAs($user)->get(route('brand-studio.photo', $other))->assertForbidden();
        $this->actingAs($user)->post(route('brand-studio.bulk'), ['ids' => [$other->id]])->assertForbidden();
        $this->actingAs($user)->get(route('brand-studio.show', 'settings'))->assertForbidden();
        $this->actingAs($user)->post(route('brand-studio.settings.update'), ['default_variant' => 'light'])->assertForbidden();
    }

    public function test_hr_can_make_items_for_anyone_and_fetch_them_in_bulk()
    {
        $hr = User::factory()->hr()->create();
        $a = Employee::factory()->create();
        $b = Employee::factory()->create();

        $this->actingAs($hr)->get(route('brand-studio.show', ['tab' => 'id-card', 'employee' => $a->id]))
            ->assertInertia(fn (Assert $page) => $page->where('subject.employeeId', $a->id)->where('canManage', true)->has('employees', 2));

        $this->actingAs($hr)->postJson(route('brand-studio.bulk'), ['ids' => [$a->id, $b->id]])
            ->assertOk()->assertJsonCount(2)->assertJsonPath('0.employeeId', $a->id);

        $this->actingAs($hr)->put(route('brand-studio.details', $b), ['blood_group' => 'AB-', 'id_valid_till' => '2027-03-31'])->assertRedirect();
        $this->assertSame('AB-', $b->fresh()->blood_group);
    }

    public function test_details_are_validated_and_card_visibility_defaults_to_email_only()
    {
        $user = $this->employeeUser();

        $this->actingAs($user)->put(route('brand-studio.details', $user->employee), ['blood_group' => 'Z+'])->assertSessionHasErrors('blood_group');

        $this->actingAs($user)->put(route('brand-studio.details', $user->employee), [
            'emergency_contact_name' => 'Peter Rufin',
            'emergency_contact_phone' => '+91 98765 00000',
            'card_public' => ['phone' => true, 'secret' => true],
        ])->assertSessionHasNoErrors();

        $employee = $user->employee->fresh();
        $this->assertSame(['phone' => true, 'whatsapp' => false, 'email' => true], $employee->card_public);
        $this->assertSame('Peter Rufin · +91 98765 00000', BrandStudio::fieldsFor($employee)['emergencyContact']);
    }

    public function test_a_photo_is_saved_privately_and_replaces_the_old_one()
    {
        Storage::fake('local');
        $user = $this->employeeUser();

        $this->actingAs($user)->post(route('brand-studio.photo.store', $user->employee), ['photo' => UploadedFile::fake()->image('me.jpg', 600, 600)])->assertRedirect();
        $first = $user->employee->fresh()->photo_path;
        Storage::disk('local')->assertExists($first);

        $this->actingAs($user)->post(route('brand-studio.photo.store', $user->employee), ['photo' => UploadedFile::fake()->image('me2.png', 600, 600)]);
        Storage::disk('local')->assertMissing($first);

        $this->actingAs($user)->get(route('brand-studio.photo', $user->employee))->assertOk();

        $this->actingAs($user)->post(route('brand-studio.photo.store', $user->employee), ['photo' => UploadedFile::fake()->image('tiny.jpg', 50, 50)])->assertSessionHasErrors('photo');
        $this->actingAs($user)->post(route('brand-studio.photo.store', $user->employee), ['photo' => UploadedFile::fake()->create('doc.pdf', 10, 'application/pdf')])->assertSessionHasErrors('photo');
    }

    public function test_the_public_card_shows_only_what_was_chosen()
    {
        $user = $this->employeeUser();
        $slug = $user->employee->cardSlug();

        $this->get(route('card.show', $slug))
            ->assertOk()
            ->assertSee('Maria Peter Rufin M')
            ->assertSee('og:title', false)
            ->assertSee($user->email)
            ->assertDontSee('wa.me')
            ->assertDontSee('+919876543210');

        $user->employee->forceFill(['card_public' => ['phone' => true, 'whatsapp' => true, 'email' => false]])->save();

        $this->get(route('card.show', $slug))->assertSee('wa.me/919876543210', false)->assertSee('tel:+919876543210', false)->assertDontSee($user->email);
    }

    public function test_the_card_of_someone_who_left_shows_the_company_instead()
    {
        $user = $this->employeeUser();
        $slug = $user->employee->cardSlug();
        $user->forceFill(['is_active' => false])->save();

        $this->get(route('card.show', $slug))->assertOk()->assertSee('no longer with Vetrik')->assertDontSee('Maria Peter Rufin M');
        $this->get(route('card.vcard', $slug))->assertNotFound();
        $this->get(route('card.show', 'not-a-card'))->assertNotFound();
    }

    public function test_the_vcard_is_version_3_with_the_company_details()
    {
        $user = $this->employeeUser();
        $response = $this->get(route('card.vcard', $user->employee->cardSlug()));

        $response->assertOk()->assertHeader('Content-Type', 'text/vcard; charset=utf-8');
        $body = $response->getContent();
        $this->assertStringContainsString("BEGIN:VCARD\r\nVERSION:3.0\r\n", $body);
        $this->assertStringContainsString('FN:Maria Peter Rufin M', $body);
        $this->assertStringContainsString('ORG:'.BrandStudio::company()['name'], $body);
        $this->assertStringContainsString('EMAIL;TYPE=INTERNET,WORK:'.$user->email, $body);
        // Personal phone is not public by default.
        $this->assertStringNotContainsString('TYPE=CELL', $body);
    }

    public function test_the_photo_position_is_saved_and_used_everywhere()
    {
        Storage::fake('local');
        $user = $this->employeeUser();
        $employee = $user->employee;

        // No saved photo yet: nothing to position.
        $this->actingAs($user)->put(route('brand-studio.photo.position', $employee), ['adjust' => ['zoom' => 2]])->assertStatus(422);

        $this->actingAs($user)->post(route('brand-studio.photo.store', $employee), [
            'photo' => UploadedFile::fake()->image('me.jpg', 600, 800),
            'adjust' => ['zoom' => 1.5, 'dx' => 0.1, 'dy' => -0.2],
        ])->assertSessionHasNoErrors();
        $this->assertSame(['zoom' => 1.5, 'dx' => 0.1, 'dy' => -0.2], $employee->fresh()->photo_adjust);

        $this->actingAs($user)->put(route('brand-studio.photo.position', $employee), ['adjust' => ['zoom' => 2, 'dx' => -0.5, 'dy' => 0.25]])->assertRedirect();
        $this->assertSame(['zoom' => 2.0, 'dx' => -0.5, 'dy' => 0.25], BrandStudio::fieldsFor($employee->fresh())['photoAdjust']);

        $this->actingAs($user)->put(route('brand-studio.photo.position', $employee), ['adjust' => ['zoom' => 9]])->assertSessionHasErrors('adjust.zoom');

        // The public card draws the photo in that position, at the photo's own
        // shape (600 × 800 at zoom 2 = 200% × 266.667% of the circle).
        $this->get(route('card.show', $employee->fresh()->cardSlug()))
            ->assertSee('class="placed" style="left: -75%; top: -70.833%; width: 200%; height: 266.667%"', false);

        // Someone else's photo position is not theirs to change.
        $other = $this->employeeUser();
        $this->actingAs($other)->put(route('brand-studio.photo.position', $employee), ['adjust' => ['zoom' => 1]])->assertForbidden();
    }

    public function test_only_an_administrator_sets_the_signatory_image()
    {
        Storage::fake('local');
        $hr = User::factory()->hr()->create();

        $this->actingAs($hr)->get(route('brand-studio.show', 'settings'))
            ->assertInertia(fn (Assert $page) => $page->where('brand.canEditSignature', false));

        $this->actingAs($hr)->post(route('brand-studio.settings.update'), [
            'default_variant' => 'light',
            'signature' => UploadedFile::fake()->image('sig.png', 520, 160),
        ])->assertForbidden();
        $this->assertSame('', app(Settings::class)->get('brand.signature'));

        // HR may still change the other Brand Studio settings.
        $this->actingAs($hr)->post(route('brand-studio.settings.update'), ['default_variant' => 'light'])->assertSessionHasNoErrors();
    }

    public function test_settings_store_the_signatory_privately_and_switch_templates_off()
    {
        Storage::fake('local');
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->post(route('brand-studio.settings.update'), [
            'default_variant' => 'light',
            'disabled_templates' => ['post-i-joined'],
            'signature' => UploadedFile::fake()->image('sig.png', 520, 160),
        ])->assertRedirect()->assertSessionHasNoErrors();

        $settings = app(Settings::class);
        $settings->flush();
        $this->assertSame('light', $settings->get('brand.default_variant'));
        $this->assertSame(['post-i-joined'], $settings->get('brand.disabled_templates'));
        Storage::disk('local')->assertExists($settings->get('brand.signature'));
        $this->actingAs($admin)->get(route('brand-studio.signatory'))->assertOk();

        $this->actingAs($admin)->post(route('brand-studio.settings.update'), ['default_variant' => 'dark', 'disabled_templates' => ['nope']])->assertSessionHasErrors('disabled_templates.0');
    }

    public function test_downloads_list_the_manifest_folders()
    {
        $folders = collect(BrandStudio::downloads());

        $this->assertSame(BrandStudio::manifest()['downloads']['folders'], $folders->pluck('folder')->all());
        $this->assertTrue($folders->every(fn ($f) => count($f['files']) > 0));
    }
}
