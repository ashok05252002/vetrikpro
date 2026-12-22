<?php

namespace App\Support;

use App\Services\OfferLetter;
use App\Services\PromotionLetter;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Throwable;

/**
 * Organisation-wide settings, stored as key/value rows and read through a
 * declared schema.
 *
 * Adding a setting means one entry in schema() plus a field on the admin form.
 * The schema is the single source of truth for a key's type, default and group,
 * so nothing here is stringly-typed at the call site.
 */
class Settings
{
    private const CACHE_KEY = 'app.settings';

    /** @var array<string, mixed>|null */
    private ?array $loaded = null;

    /**
     * Every known setting: its type, default, and which card it belongs to.
     *
     * @return array<string, array{type: string, default: mixed, group: string}>
     */
    public static function schema(): array
    {
        return [
            // Identity
            'company.name' => ['type' => 'string', 'default' => 'HRMS Task', 'group' => 'company'],
            'company.legal_name' => ['type' => 'string', 'default' => '', 'group' => 'company'],
            'company.tax_id' => ['type' => 'string', 'default' => '', 'group' => 'company'],
            // GST state code of the company's registration, e.g. "33". Decides
            // whether an invoice carries CGST+SGST or IGST.
            'company.state' => ['type' => 'string', 'default' => '', 'group' => 'company'],

            // Contact
            'company.email' => ['type' => 'string', 'default' => '', 'group' => 'contact'],
            'company.phone' => ['type' => 'string', 'default' => '', 'group' => 'contact'],
            'company.website' => ['type' => 'string', 'default' => '', 'group' => 'contact'],
            'company.address' => ['type' => 'string', 'default' => '', 'group' => 'contact'],

            // Branding — paths relative to the `uploads` disk, never URLs.
            // `logo` is for light backgrounds (and letters, emails, PDFs);
            // `logo_dark` for dark ones — the navy sidebar and dark mode.
            'company.logo' => ['type' => 'string', 'default' => '', 'group' => 'branding'],
            'company.logo_dark' => ['type' => 'string', 'default' => '', 'group' => 'branding'],
            'company.favicon' => ['type' => 'string', 'default' => '', 'group' => 'branding'],

            // Brand Studio. The signatory image is a path on the private `local`
            // disk; `templates` lists the template ids switched off.
            'brand.signature' => ['type' => 'string', 'default' => '', 'group' => 'brand'],
            'brand.default_variant' => ['type' => 'string', 'default' => 'dark', 'group' => 'brand'],
            'brand.disabled_templates' => ['type' => 'array', 'default' => [], 'group' => 'brand'],

            /*
             * Display-only regional settings. These deliberately do NOT touch
             * config('app.timezone'): timestamps are stored in the app timezone,
             * so changing it would silently reinterpret every existing row.
             * These affect rendering and nothing else.
             */
            'display.timezone' => ['type' => 'string', 'default' => 'UTC', 'group' => 'regional'],
            'display.date_format' => ['type' => 'string', 'default' => 'dmy', 'group' => 'regional'],
            'display.currency' => ['type' => 'string', 'default' => 'INR', 'group' => 'regional'],

            // Invoices: defaults for a new invoice, each editable on the invoice.
            'invoice.due_days' => ['type' => 'int', 'default' => 15, 'group' => 'invoice'],
            'invoice.terms' => ['type' => 'string', 'default' => 'Payment is due within the period stated above. Please quote the invoice number with your payment.', 'group' => 'invoice'],
            'invoice.bank_details' => ['type' => 'string', 'default' => '', 'group' => 'invoice'],

            // Email notifications (Configuration hub → Email notifications). Status
            // lists hold the statuses that send mail when a card moves into them.
            'notify.task.assigned' => ['type' => 'bool', 'default' => true, 'group' => 'notify'],
            'notify.task.urgent' => ['type' => 'bool', 'default' => true, 'group' => 'notify'],
            'notify.task.status' => ['type' => 'array', 'default' => ['in_review', 'done'], 'group' => 'notify'],
            'notify.bug.assigned' => ['type' => 'bool', 'default' => true, 'group' => 'notify'],
            'notify.bug.status' => ['type' => 'array', 'default' => ['ready_for_test', 'repeated', 'closed'], 'group' => 'notify'],
            'notify.overdue.enabled' => ['type' => 'bool', 'default' => true, 'group' => 'notify'],
            // "HH:MM" in the display timezone.
            'notify.overdue.time' => ['type' => 'string', 'default' => '17:00', 'group' => 'notify'],
            // The daily summary: every active project's status to the leadership
            // addresses, and each project's own status to its owner and the
            // people added on its Members tab.
            'notify.summary.leaders' => ['type' => 'bool', 'default' => true, 'group' => 'notify'],
            'notify.summary.emails' => ['type' => 'array', 'default' => [], 'group' => 'notify'],
            'notify.summary.projects' => ['type' => 'bool', 'default' => true, 'group' => 'notify'],
            'notify.summary.time' => ['type' => 'string', 'default' => '18:00', 'group' => 'notify'],
            // Renewal reminders (renewals:remind). The owner of each renewal and the
            // addresses below get one email a day listing what is due; customers
            // are emailed only when this master switch AND the renewal's own
            // switch are on, and then only every `customer_every` days.
            'notify.renewal.enabled' => ['type' => 'bool', 'default' => true, 'group' => 'notify'],
            'notify.renewal.time' => ['type' => 'string', 'default' => '10:00', 'group' => 'notify'],
            'notify.renewal.emails' => ['type' => 'array', 'default' => [], 'group' => 'notify'],
            'notify.renewal.customer' => ['type' => 'bool', 'default' => true, 'group' => 'notify'],
            'notify.renewal.customer_every' => ['type' => 'int', 'default' => 3, 'group' => 'notify'],
            // The start confirmation ("your plan started on … next renewal on …"),
            // sent to the customer when a renewal is added with its toggle on.
            'notify.renewal.start' => ['type' => 'bool', 'default' => true, 'group' => 'notify'],

            // Offer letter template (Configuration hub → Offer letter). The body
            // is plain text with {placeholders}; see App\Services\OfferLetter.
            'offer.title' => ['type' => 'string', 'default' => 'Offer of Employment', 'group' => 'offer'],
            'offer.body' => ['type' => 'string', 'default' => OfferLetter::DEFAULT_BODY, 'group' => 'offer'],
            'offer.signatory_name' => ['type' => 'string', 'default' => '', 'group' => 'offer'],
            'offer.signatory_title' => ['type' => 'string', 'default' => 'Human Resources', 'group' => 'offer'],
            'offer.valid_days' => ['type' => 'int', 'default' => 7, 'group' => 'offer'],
            // The welcome letter: the same letter without the salary, for staff
            // whose pay is not put in writing. Shares the signatory and validity.
            'welcome.title' => ['type' => 'string', 'default' => 'Welcome Letter', 'group' => 'offer'],
            'welcome.body' => ['type' => 'string', 'default' => OfferLetter::DEFAULT_WELCOME_BODY, 'group' => 'offer'],
            // Internship letters, with a stipend and without one.
            'internship.title' => ['type' => 'string', 'default' => 'Internship Offer', 'group' => 'offer'],
            'internship.body' => ['type' => 'string', 'default' => OfferLetter::DEFAULT_INTERNSHIP_BODY, 'group' => 'offer'],
            'internship_unpaid.title' => ['type' => 'string', 'default' => 'Internship Offer', 'group' => 'offer'],
            'internship_unpaid.body' => ['type' => 'string', 'default' => OfferLetter::DEFAULT_INTERNSHIP_UNPAID_BODY, 'group' => 'offer'],
            // Promotion and salary revision letters (App\Services\PromotionLetter).
            'promotion.title' => ['type' => 'string', 'default' => 'Letter of Promotion', 'group' => 'offer'],
            'promotion.body' => ['type' => 'string', 'default' => PromotionLetter::DEFAULT_PROMOTION_BODY, 'group' => 'offer'],
            'revision.title' => ['type' => 'string', 'default' => 'Salary Revision', 'group' => 'offer'],
            'revision.body' => ['type' => 'string', 'default' => PromotionLetter::DEFAULT_REVISION_BODY, 'group' => 'offer'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function all(): array
    {
        if ($this->loaded !== null) {
            return $this->loaded;
        }

        $defaults = array_map(fn (array $spec) => $spec['default'], static::schema());

        return $this->loaded = array_merge($defaults, $this->stored());
    }

    public function get(string $key, mixed $default = null): mixed
    {
        return $this->all()[$key] ?? $default;
    }

    /**
     * Write a batch of settings. Unknown keys are ignored rather than stored,
     * so a stray form field can never create a phantom setting.
     *
     * @param  array<string, mixed>  $values
     */
    public function set(array $values): void
    {
        $schema = static::schema();

        foreach ($values as $key => $value) {
            if (! isset($schema[$key])) {
                continue;
            }

            DB::table('settings')->updateOrInsert(
                ['key' => $key],
                ['value' => $this->serialize($value), 'updated_at' => now(), 'created_at' => now()],
            );
        }

        $this->flush();
    }

    public function flush(): void
    {
        $this->loaded = null;
        Cache::forget(self::CACHE_KEY);
    }

    /**
     * Public URL for the company logo, or null when none is set.
     */
    public function logoUrl(): ?string
    {
        return $this->imageUrl('company.logo');
    }

    /**
     * Public URL for an uploaded branding image (company.logo, company.logo_dark,
     * company.favicon), or null when none is set.
     */
    public function imageUrl(string $key): ?string
    {
        $path = (string) $this->get($key);

        return $path === '' ? null : '/uploads/'.ltrim($path, '/');
    }

    /**
     * The subset shared with every Inertia page.
     *
     * @return array<string, mixed>
     */
    public function forSharing(): array
    {
        return [
            'company' => [
                'name' => $this->get('company.name'),
                'logo' => $this->logoUrl(),
                'logo_dark' => $this->imageUrl('company.logo_dark'),
            ],
            'display' => [
                'timezone' => $this->get('display.timezone'),
                'dateFormat' => $this->get('display.date_format'),
                'currency' => $this->get('display.currency'),
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function stored(): array
    {
        try {
            $rows = Cache::rememberForever(
                self::CACHE_KEY,
                fn () => DB::table('settings')->pluck('value', 'key')->all(),
            );
        } catch (Throwable) {
            // Before the first migration there is no table to read; fall back
            // to defaults rather than breaking every request and artisan call.
            return [];
        }

        $schema = static::schema();
        $out = [];

        foreach ($rows as $key => $value) {
            if (isset($schema[$key])) {
                $out[$key] = $this->cast($value, $schema[$key]['type']);
            }
        }

        return $out;
    }

    private function cast(?string $value, string $type): mixed
    {
        if ($value === null) {
            return null;
        }

        return match ($type) {
            'bool' => filter_var($value, FILTER_VALIDATE_BOOL),
            'int' => (int) $value,
            'array' => json_decode($value, true) ?? [],
            default => $value,
        };
    }

    private function serialize(mixed $value): ?string
    {
        if (is_array($value)) {
            return json_encode($value);
        }

        if (is_bool($value)) {
            return $value ? '1' : '0';
        }

        return $value === null ? null : (string) $value;
    }

    /**
     * True once the settings table exists — used to keep boot-time reads safe
     * on a database that has not been migrated yet.
     */
    public static function tableExists(): bool
    {
        try {
            return Schema::hasTable('settings');
        } catch (Throwable) {
            return false;
        }
    }
}
