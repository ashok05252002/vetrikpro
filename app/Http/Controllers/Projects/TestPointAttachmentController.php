<?php

namespace App\Http\Controllers\Projects;

use App\Http\Controllers\Controller;
use App\Models\EmployeeDocument;
use App\Models\Project;
use App\Models\TestPoint;
use App\Models\TestPointAttachment;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Evidence images on a testing point: screenshots of what passed or failed.
 */
class TestPointAttachmentController extends Controller
{
    public function store(Request $request, Project $project, TestPoint $testPoint): RedirectResponse
    {
        $this->authorize('update', $testPoint);

        $room = TestPointAttachment::MAX_PER_POINT - $testPoint->attachments()->count();

        $upload = TestPointAttachment::uploadRules($room);
        $request->validate($upload['rules'], $upload['messages']);

        if ($room <= 0) {
            return back()->withErrors(['images' => 'This testing point already has '.TestPointAttachment::MAX_PER_POINT.' images.']);
        }

        DB::transaction(fn () => $testPoint->attachImages($request->file('images'), $request->user()));

        $count = count($request->file('images'));

        return back()->with('success', "{$count} ".str('image')->plural($count).' attached.');
    }

    /**
     * Streamed inline so it shows in an <img>, with the stored type and
     * nosniff, so a renamed file can never be run as something else.
     */
    public function show(Project $project, TestPoint $testPoint, TestPointAttachment $attachment): StreamedResponse
    {
        $this->authorize('view', $testPoint);

        return Storage::disk(EmployeeDocument::DISK)->response($attachment->file_path, $attachment->original_name, [
            'Content-Type' => $attachment->mime_type,
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=3600',
        ]);
    }

    public function destroy(Request $request, Project $project, TestPoint $testPoint, TestPointAttachment $attachment): RedirectResponse
    {
        $user = $request->user();

        abort_unless(
            $attachment->uploaded_by === $user->id || $user->can('projects.edit') || $project->isLedBy($user),
            403,
            'Only whoever attached it, the project owner or a project editor can remove this image.',
        );

        $attachment->delete();

        return back();
    }
}
