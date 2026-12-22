@php
    $icon = fn (string $path) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'.$path.'</svg>';
    $phoneIcon = $icon('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>');
    $chatIcon = $icon('<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.4A8.5 8.5 0 1 1 21 11.5z"/>');
    $mailIcon = $icon('<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>');
    $webIcon = $icon('<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>');
    $saveIcon = $icon('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>');
    $shareIcon = $icon('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>');
    $callDigits = $person['phoneDigits'] ?: \App\Support\BrandStudio::phoneDigits($company['phone']);
    $mail = $person['email'] ?: $company['email'];
    $initials = collect(preg_split('/\s+/', trim($person['name'])))->filter()->take(2)->map(fn ($p) => mb_strtoupper(mb_substr($p, 0, 1)))->implode('');
    $ogImage = $photoUrl ?: url('/brand-assets/downloads/logos/vetrik-logo-horizontal-full-color_1200px.png');
@endphp
<!DOCTYPE html>
<html lang="en">
<head>
    @include('brand-studio._card-head')
    <title>{{ $person['name'] }} · {{ $company['name'] }}</title>
    <meta name="description" content="{{ trim($person['designation'].' at '.$company['name']) }}">
    <meta property="og:type" content="profile">
    <meta property="og:title" content="{{ $person['name'] }}">
    <meta property="og:description" content="{{ trim($person['designation'].' · '.$company['name'], ' ·') }}">
    <meta property="og:url" content="{{ $cardUrl }}">
    <meta property="og:image" content="{{ $ogImage }}">
    <meta property="og:site_name" content="{{ $company['name'] }}">
    <meta name="twitter:card" content="summary">
</head>
<body>
<div class="wrap">
    <header><img src="/brand-assets/logos/vetrik-logo-horizontal-white.svg" alt="Vetrik"></header>
    <div class="photo">
        @if ($photoUrl)
            {{-- The position chosen in Brand Studio: pan in radii (50% of the circle), then zoom. --}}
            <img src="{{ $photoUrl }}" alt="{{ $person['name'] }}" style="transform: translate({{ round($photoAdjust['dx'] * 50, 3) }}%, {{ round($photoAdjust['dy'] * 50, 3) }}%) scale({{ round($photoAdjust['zoom'], 4) }})">
        @else
            {{ $initials }}
        @endif
    </div>
    <main>
        <h1>{{ $person['name'] }}</h1>
        @if ($person['designation'] !== '')
            <p class="role">{{ $person['designation'] }}</p>
        @endif
        <p class="org">{{ $company['name'] }}</p>

        <div class="actions">
            <a class="btn primary" href="{{ route('card.vcard', $slug) }}">{!! $saveIcon !!} Save contact</a>
            <a class="btn" href="tel:{{ $callDigits }}">{!! $phoneIcon !!} Call</a>
            @if ($person['whatsapp'])
                <a class="btn" href="https://wa.me/{{ $person['whatsapp'] }}" target="_blank" rel="noopener">{!! $chatIcon !!} WhatsApp</a>
            @endif
            <a class="btn" href="mailto:{{ $mail }}">{!! $mailIcon !!} Email</a>
            <a class="btn" href="{{ \App\Support\BrandStudio::websiteUrl($company['website']) }}" target="_blank" rel="noopener">{!! $webIcon !!} Website</a>
            <button class="btn" type="button" id="share">{!! $shareIcon !!} Share</button>
        </div>

        <div class="details">
            @if ($person['phone'])<div><b>Phone</b> · {{ $person['phone'] }}</div>@endif
            <div><b>Email</b> · {{ $mail }}</div>
            @unless ($person['phone'])<div><b>Office</b> · {{ $company['phone'] }}</div>@endunless
            <div><b>Office address</b> · {{ $company['address'] }}</div>
        </div>
    </main>
    <footer>{{ $company['name'] }} · {{ $company['website'] }}</footer>
</div>
<div class="toast" id="toast">Link copied</div>
<script>
    document.getElementById('share').addEventListener('click', async () => {
        const data = { title: @json($person['name'].' · '.$company['name']), url: @json($cardUrl) };
        if (navigator.share) {
            try { await navigator.share(data); } catch (e) {}
            return;
        }
        try { await navigator.clipboard.writeText(data.url); } catch (e) { window.prompt('Copy this link', data.url); return; }
        const t = document.getElementById('toast'); t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 1800);
    });
</script>
</body>
</html>
