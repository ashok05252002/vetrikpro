import { IdCardMaker } from '@/brand-studio/id-card';
import { PostsMaker, ProfileMaker } from '@/brand-studio/makers';
import type { BrandProps, Subject } from '@/brand-studio/shared';
import { DigitalCardTab, DownloadsTab, SettingsTab, SignatureTab, type DownloadFolder } from '@/brand-studio/tabs';
import { useBrandManifest } from '@/brand-studio/use-brand';
import PageHeader from '@/components/admin/page-header';
import TabNav from '@/components/tab-nav';
import AppLayout from '@/layouts/app-layout';
import { SECTIONS } from '@/lib/sections';
import { Head, router } from '@inertiajs/react';
import { Loader2 } from 'lucide-react';

type Tab = 'profile' | 'signature' | 'id-card' | 'posts' | 'card' | 'downloads' | 'settings';

interface Props {
    tab: Tab;
    subject: Subject | null;
    isSelf: boolean;
    canManage: boolean;
    employees: { id: number; name: string; code: string }[];
    brand: BrandProps;
    downloads: DownloadFolder[];
    templates: { id: string; name: string }[];
}

const LABELS: Record<Tab, string> = {
    profile: 'Profile picture',
    signature: 'Email signature',
    'id-card': 'ID card',
    posts: 'Posts',
    card: 'Digital card',
    downloads: 'Downloads',
    settings: 'Settings',
};

/** Brand Studio: Vetrik-branded items for yourself (or, for HR, anyone), drawn in the browser from the brand pack. */
export default function BrandStudio({ tab, subject, isSelf, canManage, employees, brand, downloads, templates }: Props) {
    const { manifest, error } = useBrandManifest(brand.assetBase);
    // Keep the chosen person while moving between tabs.
    const keep = canManage && subject && !isSelf ? { employee: subject.employeeId } : {};
    const tabs = (Object.keys(LABELS) as Tab[])
        .filter((t) => t !== 'settings' || canManage)
        .map((key) => ({ key, label: LABELS[key], href: route('brand-studio.show', { tab: key, ...(key === 'settings' ? {} : keep) }) }));

    const needsSubject = !['downloads', 'settings'].includes(tab);
    const makerProps = manifest && subject ? { manifest, subject, brand, isSelf, canManage } : null;

    return (
        <AppLayout
            breadcrumbs={[
                { title: 'Brand Studio', href: '/brand-studio' },
                { title: LABELS[tab], href: route('brand-studio.show', tab) },
            ]}
        >
            <Head title={`${LABELS[tab]} · Brand Studio`} />

            <div className="flex flex-col gap-4 p-4 md:p-6">
                <PageHeader
                    icon={SECTIONS.brand.icon}
                    tone={SECTIONS.brand.tone}
                    title="Brand Studio"
                    description="Make your Vetrik profile picture, email signature, ID card, posts and digital visiting card."
                    action={
                        canManage &&
                        needsSubject && (
                            <label className="flex items-center gap-2 text-sm">
                                <span className="text-muted-foreground">Making for</span>
                                <select
                                    className="border-input bg-background h-9 max-w-64 rounded-md border px-2 text-sm"
                                    value={subject?.employeeId ?? ''}
                                    onChange={(e) => router.get(route('brand-studio.show', tab), e.target.value ? { employee: e.target.value } : {})}
                                >
                                    {!subject && <option value="">Choose an employee…</option>}
                                    {employees.map((e) => (
                                        <option key={e.id} value={e.id}>
                                            {e.name}
                                            {e.code ? ` (${e.code})` : ''}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        )
                    }
                />

                <TabNav<Tab> label="Brand Studio" active={tab} tabs={tabs} />

                {error && <p className="text-destructive text-sm">{error}</p>}

                {tab === 'downloads' && <DownloadsTab folders={downloads} />}
                {tab === 'settings' && <SettingsTab brand={brand} templates={templates} />}

                {needsSubject && !subject && (
                    <p className="text-muted-foreground text-sm">
                        {canManage
                            ? 'Choose an employee above to make their items.'
                            : 'Your login has no employee record yet, so there is nothing to fill the templates with. Ask HR to add you.'}
                    </p>
                )}

                {needsSubject && subject && !manifest && !error && (
                    <p className="text-muted-foreground flex items-center gap-2 text-sm">
                        <Loader2 className="size-4 animate-spin" /> Loading fonts and templates…
                    </p>
                )}

                {makerProps && tab === 'profile' && <ProfileMaker key={subject!.employeeId} {...makerProps} />}
                {makerProps && tab === 'posts' && <PostsMaker key={subject!.employeeId} {...makerProps} />}
                {makerProps && tab === 'id-card' && <IdCardMaker key={subject!.employeeId} {...makerProps} employees={employees} />}
                {makerProps && tab === 'signature' && (
                    <SignatureTab key={subject!.employeeId} manifest={makerProps.manifest} subject={subject!} brand={brand} />
                )}
                {subject && tab === 'card' && <DigitalCardTab key={subject.employeeId} subject={subject} brand={brand} isSelf={isSelf} />}
            </div>
        </AppLayout>
    );
}
