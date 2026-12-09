Daily summary · {{ $today }} — {{ $totals['projects'] === 1 ? $projects[0]['name'] : $totals['projects'].' active projects' }}

{{ $greeting }}

Changes are since the last summary ({{ $sinceLabel }}).
Open tasks {{ $totals['open_tasks'] }} · Overdue {{ $totals['overdue'] }} · Open bugs {{ $totals['open_bugs'] }} · Awaiting review {{ $totals['reviews'] }} · Done since last {{ $totals['completed'] }}
@foreach ($projects as $p)

== {{ $p['name'] }} ({{ $p['code'] }}) — {{ $p['progress'] }}% done ==
Owner {{ $p['owner'] ?? '—' }}{{ $p['due'] ? ' · due '.$p['due'] : '' }}
@foreach ($p['stages'] as $stage){{ $stage['label'] }} {{ $stage['count'] }}{{ $loop->last ? '' : ' · ' }}@endforeach

{{ $p['url'] }}

PENDING
@foreach (['Overdue tasks' => $p['pending']['overdue'], 'Due in the next 7 days' => $p['pending']['due_soon']] as $title => $list)
@if ($list['rows'])
{{ $title }}:
@foreach ($list['rows'] as $row)
- {{ $row['reference'] }} {{ $row['title'] }}{{ isset($row['days']) ? ' — '.$row['days'].' days late' : '' }} · {{ $row['assignee'] ?? 'unassigned' }}
@endforeach
@if ($list['more'])
  and {{ $list['more'] }} more
@endif
@endif
@endforeach
@if ($p['counts']['open_bugs'])
Open bugs: {{ $p['counts']['open_bugs'] }} — {{ $p['bugs_url'] }}
@endif
@if ($p['counts']['reviews'])
Merge requests awaiting review: {{ $p['counts']['reviews'] }} — {{ $p['reviews_url'] }}
@endif

SINCE THE LAST SUMMARY
@if (! $p['changed'])
No changes.
@else
{{ $p['counts']['created'] }} tasks created · {{ $p['counts']['completed'] }} completed · {{ $p['counts']['bugs_reported'] }} bugs reported · {{ $p['counts']['bugs_closed'] }} closed · {{ $p['counts']['merged'] }} merged
@foreach (['Tasks' => $p['changes']['tasks']] as $title => $list)
@foreach ($list['rows'] as $row)
- {{ $row['reference'] }} {{ $row['title'] }}: {{ $row['created'] ? 'New' : $row['from'] }} → {{ $row['to'] }}{{ $row['by'] ? ' (by '.$row['by'].')' : '' }}
@endforeach
@if ($list['more'])
  and {{ $list['more'] }} more {{ strtolower($title) }}
@endif
@endforeach
@endif
@endforeach

— The {{ $brand['name'] }} team
