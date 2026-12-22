<?php

namespace App\Models;

use App\Enums\OnboardingStatus;
use Database\Factories\EmployeeFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class Employee extends Model
{
    /** @use HasFactory<EmployeeFactory> */
    use HasFactory;

    protected $fillable = [
        'user_id',
        'department_id',
        'designation_id',
        'employee_code',
        'phone',
        'date_of_birth',
        'gender',
        'date_of_joining',
        'employment_type',
        'salary',
        'has_stipend',
        'stipend',
        'address',
        'status',
        'bank_account_name',
        'bank_account_number',
        'bank_ifsc',
        'bank_name',
        'bank_branch',
    ];

    /**
     * Onboarding columns change only through the onboarding flow, never mass assignment.
     *
     * Pay never leaves the server unless asked for: withPayFor() shows it to a
     * viewer whose role has the salary or stipend permission. A page that
     * forgets the check shows nothing rather than leaking it.
     */
    protected $hidden = ['bank_account_number', 'offer_letter_path', 'salary', 'stipend'];

    protected function casts(): array
    {
        return [
            'date_of_birth' => 'date:Y-m-d',
            'date_of_joining' => 'date:Y-m-d',
            'salary' => 'decimal:2',
            'has_stipend' => 'boolean',
            'stipend' => 'decimal:2',
            'bank_account_number' => 'encrypted',
            'onboarding_status' => OnboardingStatus::class,
            'invited_at' => 'datetime',
            'onboarding_submitted_at' => 'datetime',
            'onboarding_completed_at' => 'datetime',
            'archived_at' => 'datetime',
            'id_valid_till' => 'date:Y-m-d',
            'card_public' => 'array',
            'photo_adjust' => 'array',
        ];
    }

    protected static function booted(): void
    {
        // Document rows go by cascade, which fires no model events, so the
        // files are removed here, once, for the whole folder.
        static::deleted(function (Employee $employee) {
            $employee->purgeDocumentFiles();
            $employee->deletePhoto();
        });
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function isArchived(): bool
    {
        return $this->archived_at !== null;
    }

    public const INTERN = 'intern';

    public function isIntern(): bool
    {
        return $this->employment_type === self::INTERN;
    }

    /** The permission that guards this person's pay: a salary for staff, a stipend for interns. */
    public function payPermission(): string
    {
        return $this->isIntern() ? 'interns.stipend' : 'employees.salary';
    }

    /** Show the pay amounts, hidden by default, to a viewer who may see them, for serialising. */
    public function withPayFor(User $viewer): static
    {
        return $viewer->canSeePayOf($this) ? $this->makeVisible(['salary', 'stipend']) : $this;
    }

    /** @param  Builder<Employee>  $query */
    public function scopeInterns(Builder $query): Builder
    {
        return $query->where('employment_type', self::INTERN);
    }

    /** @param  Builder<Employee>  $query */
    public function scopeStaff(Builder $query): Builder
    {
        return $query->where('employment_type', '!=', self::INTERN);
    }

    /** @param  Builder<Employee>  $query */
    public function scopeCurrent(Builder $query): Builder
    {
        return $query->whereNull('archived_at');
    }

    /** @param  Builder<Employee>  $query */
    public function scopeArchived(Builder $query): Builder
    {
        return $query->whereNotNull('archived_at');
    }

    /** Promotions and salary revisions, newest first. */
    public function promotions(): HasMany
    {
        return $this->hasMany(Promotion::class)->latest('effective_date')->latest('id');
    }

    public function documents(): HasMany
    {
        return $this->hasMany(EmployeeDocument::class)->latest();
    }

    /**
     * "XXXX XXXX 1234": enough for HR to confirm the right account without
     * the full number sitting on every screen.
     */
    public function maskedAccountNumber(): ?string
    {
        $number = $this->bank_account_number;

        return $number ? str_repeat('•', max(0, strlen($number) - 4)).substr($number, -4) : null;
    }

    public function isOnboarding(): bool
    {
        return $this->onboarding_status !== null && $this->onboarding_status !== OnboardingStatus::Completed;
    }

    public function purgeDocumentFiles(): void
    {
        Storage::disk(EmployeeDocument::DISK)->deleteDirectory(EmployeeDocument::directoryFor($this->id));
    }

    /** Brand Studio photo, on the private disk. */
    public const PHOTO_DISK = 'local';

    public function deletePhoto(): void
    {
        if ($this->photo_path) {
            Storage::disk(self::PHOTO_DISK)->delete($this->photo_path);
        }
    }

    /** Still with the company: login active and not archived. */
    public function isActiveStaff(): bool
    {
        return $this->archived_at === null && (bool) $this->user?->is_active;
    }

    /**
     * The public card's address, made once and then kept, e.g. "maria-k7q2".
     * Readable, but not guessable from the database id.
     */
    public function cardSlug(): string
    {
        if ($this->card_slug) {
            return $this->card_slug;
        }

        $first = Str::slug(Str::before(trim((string) $this->user?->name), ' ')) ?: 'card';

        do {
            $slug = Str::limit($first, 40, '').'-'.Str::lower(Str::random(4));
        } while (static::query()->where('card_slug', $slug)->exists());

        $this->forceFill(['card_slug' => $slug])->saveQuietly();

        return $slug;
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    public function designation(): BelongsTo
    {
        return $this->belongsTo(Designation::class);
    }

    /**
     * Next sequential code, e.g. EMP-0007.
     */
    public static function nextCode(): string
    {
        $last = static::query()->orderByDesc('id')->value('employee_code');
        $number = $last && preg_match('/(\d+)$/', $last, $m) ? ((int) $m[1]) + 1 : 1;

        return 'EMP-'.str_pad((string) $number, 4, '0', STR_PAD_LEFT);
    }
}
