<!DOCTYPE html>
<html lang="en">
<head>
    @include('brand-studio._card-head')
    <title>{{ $company['name'] }}</title>
    <meta name="robots" content="noindex">
    <meta property="og:title" content="{{ $company['name'] }}">
    <meta property="og:image" content="{{ url('/brand-assets/downloads/logos/vetrik-logo-horizontal-full-color_1200px.png') }}">
</head>
<body>
<div class="wrap">
    <header style="padding-bottom: 28px"><img src="/brand-assets/logos/vetrik-logo-horizontal-white.svg" alt="Vetrik"></header>
    <main>
        <h1 style="font-size: 24px; margin-top: 24px">This person is no longer with Vetrik</h1>
        <p class="org">You can still reach the company:</p>
        <div class="actions">
            <a class="btn" href="tel:{{ \App\Support\BrandStudio::phoneDigits($company['phone']) }}">Call</a>
            <a class="btn" href="mailto:{{ $company['email'] }}">Email</a>
            <a class="btn primary" href="{{ \App\Support\BrandStudio::websiteUrl($company['website']) }}">{{ $company['website'] }}</a>
        </div>
        <div class="details">
            <div><b>Phone</b> · {{ $company['phone'] }}</div>
            <div><b>Email</b> · {{ $company['email'] }}</div>
            <div><b>Address</b> · {{ $company['address'] }}</div>
        </div>
    </main>
    <footer>{{ $company['name'] }}</footer>
</div>
</body>
</html>
