<?php

namespace Tests\Feature\Work;

use App\Models\EmployeeDocument;
use App\Models\Project;
use App\Models\TestPoint;
use App\Models\TestPointAttachment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use RuntimeException;
use Tests\TestCase;

/**
 * Screenshots sent with the Report-a-bug form: saved with the bug, under the
 * same limits as the bug page's own upload.
 */
class ReportBugWithImagesTest extends TestCase
{
    use RefreshDatabase;

    private Project $project;

    private User $tester;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake(EmployeeDocument::DISK);

        $this->project = Project::factory()->create();
        $this->tester = User::factory()->create();
        $this->project->members()->attach($this->tester);
    }

    private function report(array $images = [], ?User $as = null)
    {
        return $this->actingAs($as ?? $this->tester)->post(route('testing.points.store', $this->project), [
            'title' => 'Payslip total is off by one rupee',
            'actual_result' => 'Shows 24,999.',
            'status' => 'open',
            'priority' => 'medium',
            ...($images ? ['images' => $images] : []),
        ]);
    }

    private function files(): array
    {
        return Storage::disk(EmployeeDocument::DISK)->allFiles();
    }

    public function test_a_bug_is_reported_with_its_screenshots()
    {
        $this->report([UploadedFile::fake()->image('payslip.png'), UploadedFile::fake()->image('total.jpg')])
            ->assertSessionHasNoErrors()
            ->assertSessionHas('success', fn ($message) => str_ends_with($message, 'created with 2 images.'));

        $point = TestPoint::sole();
        $this->assertSame(['payslip.png', 'total.jpg'], $point->attachments->pluck('original_name')->all());
        $this->assertSame($this->tester->id, $point->attachments->first()->uploaded_by);

        foreach ($point->attachments as $attachment) {
            Storage::disk(EmployeeDocument::DISK)->assertExists($attachment->file_path);
            $this->assertStringStartsWith($point->attachmentDirectory(), $attachment->file_path);
        }
    }

    public function test_a_bug_can_still_be_reported_without_images()
    {
        $this->report()->assertSessionHasNoErrors()->assertSessionHas('success', fn ($message) => str_ends_with($message, 'created.'));

        $this->assertSame(0, TestPoint::sole()->attachments()->count());
    }

    public function test_wrong_types_and_big_files_refuse_the_whole_report()
    {
        $this->report([UploadedFile::fake()->image('ok.png'), UploadedFile::fake()->create('clip.mp4', 500, 'video/mp4')])
            ->assertSessionHasErrors(['images.1' => 'Only images can be attached — no videos or documents.']);
        $this->report([UploadedFile::fake()->create('icon.svg', 5, 'image/svg+xml')])->assertSessionHasErrors('images.0');
        $this->report([UploadedFile::fake()->image('huge.png')->size(2049)])
            ->assertSessionHasErrors(['images.0' => 'Each image must be 2 MB or smaller.']);

        $this->assertSame(0, TestPoint::count());
        $this->assertSame([], $this->files());
    }

    public function test_no_more_than_twenty_images()
    {
        $images = fn (int $n) => array_map(fn ($i) => UploadedFile::fake()->image("s{$i}.png"), range(1, $n));

        $this->report($images(21))->assertSessionHasErrors('images');
        $this->assertSame(0, TestPoint::count());

        $this->report($images(TestPointAttachment::MAX_PER_POINT))->assertSessionHasNoErrors();
        $this->assertSame(20, TestPoint::sole()->attachments()->count());
    }

    public function test_a_failed_save_leaves_no_bug_and_no_files()
    {
        TestPointAttachment::created(function (TestPointAttachment $attachment) {
            if ($attachment->original_name === 'second.png') {
                throw new RuntimeException('Disk hiccup');
            }
        });

        $this->withoutExceptionHandling();

        try {
            $this->report([UploadedFile::fake()->image('first.png'), UploadedFile::fake()->image('second.png')]);
            $this->fail('The save should have failed.');
        } catch (RuntimeException $e) {
            $this->assertSame('Disk hiccup', $e->getMessage());
        }

        $this->assertSame(0, TestPoint::count());
        $this->assertSame(0, TestPointAttachment::count());
        $this->assertSame([], $this->files());
    }

    public function test_outsiders_cannot_report_with_images()
    {
        $this->report([UploadedFile::fake()->image('a.png')], User::factory()->create())->assertForbidden();

        $this->assertSame([], $this->files());
    }

    public function test_editing_a_bug_does_not_take_images()
    {
        $this->report();
        $point = TestPoint::sole();

        $this->actingAs($this->tester)->put(route('testing.points.update', [$this->project, $point]), [
            'title' => 'Renamed',
            'status' => 'open',
            'priority' => 'medium',
            'images' => [UploadedFile::fake()->image('a.png')],
        ])->assertSessionHasErrors('images');

        $this->assertSame(0, $point->attachments()->count());
    }

    public function test_the_board_and_list_show_how_many_images_a_bug_has()
    {
        $this->report([UploadedFile::fake()->image('a.png'), UploadedFile::fake()->image('b.png')]);

        $this->actingAs($this->tester)->get(route('testing.points.index', $this->project))
            ->assertInertia(fn (Assert $page) => $page->where('columns.0.items.0.attachments_count', 2));

        $this->actingAs($this->tester)->get(route('testing.points.index', [$this->project, 'view' => 'list']))
            ->assertInertia(fn (Assert $page) => $page->where('list.data.0.attachments_count', 2));
    }
}
