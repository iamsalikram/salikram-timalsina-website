import React, { useMemo, useState } from 'react';
import { ArrowRight, Compass, MapPin, Mountain, Wallet } from 'lucide-react';
import type { TravelDestinationRecord, V2SiteConfig } from '../../../shared/v2Types';
import { useV2I18n } from '../../i18n/v2I18n';
import { Link } from '../../router';
import { V2HeroBanner, V2ResilientImg, V2SectionHeading } from '../components/V2EditorialUI';

export function V2TravelPage({
  v2Config,
  destinations,
}: {
  v2Config: V2SiteConfig;
  destinations: TravelDestinationRecord[];
}) {
  const { locale, t } = useV2I18n();
  const [selectedId, setSelectedId] = useState<string>(destinations[0]?.id || '');
  const [routeTab, setRouteTab] = useState<'itinerary' | 'budget' | 'photos' | 'video'>('itinerary');

  const selected = useMemo(
    () => destinations.find((d) => d.id === selectedId) || destinations[0] || null,
    [destinations, selectedId]
  );

  return (
    <div>
      <V2HeroBanner
        image={v2Config.assets.travelBanner}
        eyebrow={t('home.travelDiaries')}
        title={selected ? (locale === 'ne' ? selected.nameNe || selected.name : selected.name) : 'Travel Journals'}
        subtitle={
          selected
            ? selected.summary
            : 'Field stories, mountain passes, routes and travel photography across Nepal.'
        }
        heightClass="min-h-[290px] sm:min-h-[340px]"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-16">
        {/* Destination Journal Highlights */}
        <section className="space-y-6">
          <V2SectionHeading
            title={t('travel.exploreByPlace')}
            subtitle="Photographic travel journals, itineraries, and notes from the road."
          />

          {destinations.length === 0 ? (
            <div className="rounded-2xl border border-[#E5E7EB] dark:border-[#1C3554] bg-white/60 dark:bg-[#0D223B]/60 px-6 py-12 text-center">
              <p className="text-sm text-[#64748B] dark:text-slate-400">
                {v2Config.emptyStates?.travel || 'No travel stories published yet.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {destinations.map((d) => {
                const isActive = selected?.id === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedId(d.id)}
                    className={`text-left group rounded-2xl overflow-hidden border transition-all flex flex-col ${
                      isActive
                        ? 'bg-[#FFF8F2] dark:bg-[#FF7000]/10 border-[#FF7000] shadow-sm'
                        : 'bg-white dark:bg-[#0D223B] border-[#E5E7EB] dark:border-[#1C3554] hover:border-[#FF7000]/60'
                    }`}
                  >
                    <div className="aspect-[16/10] w-full overflow-hidden bg-[#0D223B]">
                      <V2ResilientImg
                        src={d.coverImage}
                        alt={d.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-[#FF7000] uppercase tracking-wider flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span>{d.region || d.altitude || 'Nepal'}</span>
                          {d.duration && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{d.duration}</span>
                            </>
                          )}
                        </p>
                        <h3 className="font-v2-serif font-bold text-xl text-[#0B1930] dark:text-white group-hover:text-[#FF7000] transition-colors">
                          {locale === 'ne' ? d.nameNe || d.name : d.name}
                        </h3>
                        <p className="text-sm text-[#374151] dark:text-slate-300 line-clamp-2 leading-relaxed">
                          {d.summary}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF7000]">
                        <span>{isActive ? 'Selected story' : 'Read itinerary & notes'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Active Destination Itinerary, Story & Media Tabs */}
        {selected && (
          <section className="space-y-6 border-t border-[#E5E7EB] dark:border-[#1C3554] pt-12">
            <V2SectionHeading
              title={`${t('travel.sampleRoute')}: ${locale === 'ne' ? selected.nameNe || selected.name : selected.name}`}
            />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 space-y-4">
                <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#0D223B]">
                  <V2ResilientImg
                    src={selected.coverImage}
                    alt={selected.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554]">
                    <p className="text-[11px] text-[#64748B]">Duration</p>
                    <p className="text-sm font-bold text-[#0B1930] dark:text-white">{selected.duration || '—'}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554]">
                    <p className="text-[11px] text-[#64748B]">Season</p>
                    <p className="text-sm font-bold text-[#0B1930] dark:text-white">{selected.bestSeason || selected.difficulty || '—'}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554]">
                    <p className="text-[11px] text-[#64748B]">Altitude</p>
                    <p className="text-sm font-bold text-[#0B1930] dark:text-white">{selected.altitude || '—'}</p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-5">
                <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] dark:border-[#1C3554] pb-3">
                  {(['itinerary', 'budget', 'photos', 'video'] as const).map((tabKey) => (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => setRouteTab(tabKey)}
                      className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-colors ${
                        routeTab === tabKey
                          ? 'bg-[#FF7000] text-white'
                          : 'text-[#374151] dark:text-slate-300 hover:bg-[#FFF1E5] dark:hover:bg-white/10'
                      }`}
                    >
                      {t(`travel.${tabKey}`)}
                    </button>
                  ))}
                </div>

                {routeTab === 'itinerary' && (
                  <div className="relative pl-8 space-y-6">
                    <div className="absolute left-3 top-2 bottom-2 w-[2px] bg-[#FF7000]/50" aria-hidden="true" />
                    {(selected.itinerary || []).length === 0 ? (
                      <p className="text-sm text-[#64748B]">Field notes can be edited in CMS → Travel.</p>
                    ) : (
                      selected.itinerary.map((day) => (
                        <div key={day.day} className="relative">
                          <span className="absolute -left-8 top-0 w-6 h-6 rounded-full bg-[#FF7000] text-white text-xs font-bold flex items-center justify-center tabular-nums">
                            {day.day}
                          </span>
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <h4 className="font-v2-serif font-bold text-base text-[#0B1930] dark:text-white">{day.title}</h4>
                            {day.elevation && (
                              <span className="text-xs font-medium text-[#FF7000] inline-flex items-center gap-1">
                                <Mountain className="w-3.5 h-3.5" /> {day.elevation}
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-[#374151] dark:text-slate-300 mt-1 leading-relaxed">{day.description}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {routeTab === 'budget' && (
                  <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554] bg-white dark:bg-[#0D223B] rounded-xl border border-[#E5E7EB] dark:border-[#1C3554] px-5">
                    {(selected.budget || []).length === 0 ? (
                      <p className="py-6 text-sm text-[#64748B]">Budget notes can be added in CMS → Travel.</p>
                    ) : (
                      selected.budget.map((b, i) => (
                        <div key={i} className="py-3.5 flex items-center justify-between gap-4 text-sm">
                          <div>
                            <p className="font-semibold text-[#0B1930] dark:text-white flex items-center gap-1.5">
                              <Wallet className="w-4 h-4 text-[#FF7000]" /> {b.label}
                            </p>
                            {b.notes && <p className="text-xs text-[#64748B]">{b.notes}</p>}
                          </div>
                          <span className="font-semibold tabular-nums text-[#0B1930] dark:text-white">{b.amount}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {routeTab === 'photos' && (
                  <div className="p-6 rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] flex items-center justify-between gap-4">
                    <span className="text-sm text-[#374151] dark:text-slate-300">Explore photographs captured on this route.</span>
                    <Link
                      href={selected.linkedGallerySlug ? `/gallery/${selected.linkedGallerySlug}` : '/gallery'}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#FF7000]"
                    >
                      <Compass className="w-4 h-4" /> Open Gallery
                    </Link>
                  </div>
                )}

                {routeTab === 'video' && (
                  <div className="p-6 rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] flex items-center justify-between gap-4">
                    <span className="text-sm text-[#374151] dark:text-slate-300">Watch related travel films from Nepal.</span>
                    <Link
                      href={selected.linkedVideoSlug ? `/videos/${selected.linkedVideoSlug}` : '/videos'}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#FF7000]"
                    >
                      Open Video Gallery <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Field Frames Photographic Gallery */}
        {(v2Config.assets.travelPanoramaUrl ||
          v2Config.assets.travelCliffPhotoUrl ||
          v2Config.assets.travelLakePhotoUrl ||
          v2Config.assets.mountainGalleryPhotoUrl) && (
          <section className="space-y-6 border-t border-[#E5E7EB] dark:border-[#1C3554] pt-12">
            <V2SectionHeading title={locale === 'ne' ? 'यात्राका विशेष झलकहरू' : 'Field Frames'} />
            {v2Config.assets.travelPanoramaUrl && (
              <div className="rounded-2xl overflow-hidden bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] shadow-sm">
                <V2ResilientImg
                  src={v2Config.assets.travelPanoramaUrl}
                  alt={v2Config.imageFraming?.travelPanoramaUrl?.altText || 'Warm light sweeping over a rocky ridge'}
                  className="w-full h-40 sm:h-56 object-cover"
                />
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {v2Config.assets.travelCliffPhotoUrl && (
                <Link
                  href="/gallery/kalinchok-january-2026"
                  className="group rounded-2xl overflow-hidden border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] flex flex-col"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#0D223B]">
                    <V2ResilientImg
                      src={v2Config.assets.travelCliffPhotoUrl}
                      alt={v2Config.imageFraming?.travelCliffPhotoUrl?.altText || 'Kalinchok trail ridge'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="p-4">
                    <p className="text-xs font-semibold text-[#FF7000] uppercase tracking-wider">Kalinchok</p>
                    <p className="font-v2-serif font-bold text-base text-[#0B1930] dark:text-white mt-0.5">
                      School visit to Kalinchok, 17–18 January
                    </p>
                  </div>
                </Link>
              )}
              {v2Config.assets.mountainGalleryPhotoUrl && (
                <Link
                  href="/gallery/mustang-grade-12-tour-2020"
                  className="group rounded-2xl overflow-hidden border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] flex flex-col"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#0D223B]">
                    <V2ResilientImg
                      src={v2Config.assets.mountainGalleryPhotoUrl}
                      alt={v2Config.imageFraming?.mountainGalleryPhotoUrl?.altText || 'Mustang snow ridge'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="p-4">
                    <p className="text-xs font-semibold text-[#FF7000] uppercase tracking-wider">Mustang</p>
                    <p className="font-v2-serif font-bold text-base text-[#0B1930] dark:text-white mt-0.5">
                      Grade 12 educational tour, 2020
                    </p>
                  </div>
                </Link>
              )}
              {v2Config.assets.travelLakePhotoUrl && (
                <Link
                  href="/gallery"
                  className="group rounded-2xl overflow-hidden border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] flex flex-col"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#0D223B]">
                    <V2ResilientImg
                      src={v2Config.assets.travelLakePhotoUrl}
                      alt={v2Config.imageFraming?.travelLakePhotoUrl?.altText || 'Quiet lake reflection'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="p-4">
                    <p className="text-xs font-semibold text-[#FF7000] uppercase tracking-wider">Field Frame</p>
                    <p className="font-v2-serif font-bold text-base text-[#0B1930] dark:text-white mt-0.5">
                      Lakeside Stillness
                    </p>
                  </div>
                </Link>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
