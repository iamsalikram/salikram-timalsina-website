import React, { useMemo, useState } from 'react';
import { ArrowRight, Compass, MapPin, Mountain, Wallet } from 'lucide-react';
import type { TravelDestinationRecord, V2SiteConfig } from '../../../shared/v2Types';
import { useV2I18n } from '../../i18n/v2I18n';
import { Link } from '../../router';
import { V2HeroBanner, V2ResilientImg, V2SectionHeading } from '../components/V2EditorialUI';

// Simplified geographic silhouette of Nepal in SVG coordinates (viewBox 0 0 800 380)
const NEPAL_SVG_PATH =
  'M 42 156 L 78 130 L 116 122 L 154 102 L 195 110 L 236 122 L 288 124 L 336 146 L 382 156 L 424 168 L 468 178 L 516 196 L 568 202 L 618 214 L 664 218 L 708 212 L 752 224 L 744 260 L 722 288 L 690 318 L 640 326 L 580 314 L 520 302 L 468 294 L 410 278 L 352 262 L 298 250 L 244 236 L 192 222 L 138 208 L 88 192 L 54 176 Z';

function projectNepalCoord(lat: number, lon: number): { x: number; y: number } {
  // Nepal bounding box approx: lon 80.0..88.2, lat 26.3..30.5
  const x = 45 + ((lon - 80.0) / 8.2) * 705;
  const y = 320 - ((lat - 26.3) / 4.2) * 215;
  return {
    x: Math.max(58, Math.min(735, x)),
    y: Math.max(118, Math.min(310, y)),
  };
}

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
        title={selected ? selected.name : 'Explore Nepal'}
        subtitle={
          selected
            ? selected.summary
            : 'Field stories, mountain passes, routes and travel notes from across the Himalayas.'
        }
        heightClass="min-h-[290px] sm:min-h-[340px]"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-16">
        {/* Explore by Place: Interactive Nepal SVG Map + Destination List */}
        <section className="space-y-6">
          <V2SectionHeading
            title={t('travel.exploreByPlace')}
            subtitle="Select a destination on the map or list to inspect its route and field notes."
          />

          {destinations.length === 0 ? (
            <div className="rounded-2xl border border-[#E5E7EB] dark:border-[#1C3554] bg-white/60 dark:bg-[#0D223B]/60 px-6 py-12 text-center">
              <p className="text-sm text-[#64748B] dark:text-slate-400">
                {v2Config.emptyStates?.travel || 'No travel stories published yet.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Interactive Topographic Nepal Map */}
              <div className="lg:col-span-7 relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#0F2C2B] via-[#153D37] to-[#0B2229] p-4 sm:p-6 border border-[#1E4F46] shadow-md">
                <svg
                  viewBox="0 0 800 380"
                  className="w-full h-auto select-none"
                  role="img"
                  aria-label="Interactive map of Nepal travel destinations"
                >
                  {/* Subtle contour lines */}
                  <g stroke="#2B675A" strokeWidth="1" fill="none" opacity="0.35">
                    <path d="M 30 90 Q 250 150 480 120 T 790 180" />
                    <path d="M 10 210 Q 220 260 440 230 T 780 280" />
                    <path d="M 80 320 Q 320 290 540 340 T 790 310" />
                  </g>
                  {/* Nepal outline */}
                  <path
                    d={NEPAL_SVG_PATH}
                    fill="#1C4E45"
                    stroke="#FFFFFF"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                  {/* Connecting trail lines between destinations */}
                  {destinations.length > 1 && (
                    <polyline
                      points={destinations
                        .map((d) => {
                          const pt = projectNepalCoord(d.latitude, d.longitude);
                          return `${pt.x},${pt.y}`;
                        })
                        .join(' ')}
                      fill="none"
                      stroke="#FF7000"
                      strokeWidth="2"
                      strokeDasharray="6 6"
                      opacity="0.7"
                    />
                  )}
                  {/* Clickable Orange Destination Markers */}
                  {destinations.map((d) => {
                    const pt = projectNepalCoord(d.latitude, d.longitude);
                    const isActive = selected?.id === d.id;
                    return (
                      <g
                        key={d.id}
                        transform={`translate(${pt.x}, ${pt.y})`}
                        onClick={() => setSelectedId(d.id)}
                        className="cursor-pointer"
                        role="button"
                        tabIndex={0}
                        aria-label={`Select ${d.name}`}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedId(d.id);
                          }
                        }}
                      >
                        {isActive && <circle r="18" fill="#FF7000" opacity="0.28" />}
                        <circle r={isActive ? 9 : 6.5} fill="#FF7000" stroke="#FFFFFF" strokeWidth="2.5" />
                        <text
                          y="-14"
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize={isActive ? 15 : 13}
                          fontWeight={isActive ? 700 : 500}
                          fontFamily="Lora, Georgia, serif"
                        >
                          {locale === 'ne' ? d.nameNe || d.name : d.name}
                        </text>
                      </g>
                    );
                  })}
                  {/* North Arrow & Scale Bar */}
                  <g transform="translate(735, 62)" fill="#E2E8F0">
                    <path d="M0 -18 L7 6 L0 2 L-7 6 Z" />
                    <text y="-24" textAnchor="middle" fontSize="11" fontWeight="700">N</text>
                  </g>
                  <g transform="translate(46, 344)" stroke="#E2E8F0" strokeWidth="2">
                    <line x1="0" y1="0" x2="100" y2="0" />
                    <line x1="0" y1="-4" x2="0" y2="4" />
                    <line x1="100" y1="-4" x2="100" y2="4" />
                    <text x="50" y="16" textAnchor="middle" fill="#E2E8F0" stroke="none" fontSize="10">~100 km (approx)</text>
                  </g>
                </svg>
              </div>

              {/* Right Destination Selector Cards */}
              <div className="lg:col-span-5 space-y-3">
                {destinations.map((d) => {
                  const isActive = selected?.id === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setSelectedId(d.id)}
                      className={`w-full text-left flex items-center gap-4 p-3 rounded-xl border transition-all ${
                        isActive
                          ? 'bg-[#FFF1E5] dark:bg-[#FF7000]/15 border-[#FF7000]'
                          : 'bg-white dark:bg-[#0D223B] border-[#E5E7EB] dark:border-[#1C3554] hover:border-[#FF7000]/60'
                      }`}
                    >
                      <div className="w-20 h-16 rounded-lg overflow-hidden shrink-0 bg-[#0D223B]">
                        <V2ResilientImg src={d.coverImage} alt={d.name} className="w-full h-full object-cover" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-v2-serif font-bold text-base text-[#0B1930] dark:text-white flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#FF7000] shrink-0" />
                          <span className="truncate">{locale === 'ne' ? d.nameNe || d.name : d.name}</span>
                        </p>
                        <p className="text-xs text-[#64748B] dark:text-slate-400 truncate">{d.region} · {d.duration}</p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#FF7000] shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Featured Journeys 3-Col */}
        {destinations.length > 0 && (
          <section className="space-y-6">
            <V2SectionHeading title={t('travel.featuredJourneys')} />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {destinations.slice(0, 3).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedId(d.id)}
                  className="text-left group flex flex-col"
                >
                  <div className="aspect-[16/10] w-full rounded-xl overflow-hidden bg-[#0D223B] mb-3">
                    <V2ResilientImg
                      src={d.coverImage}
                      alt={d.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <p className="text-xs font-semibold text-[#FF7000] uppercase tracking-wider">{d.altitude || d.region}</p>
                  <h3 className="font-v2-serif font-bold text-xl text-[#0B1930] dark:text-white group-hover:text-[#FF7000] mt-1">
                    {locale === 'ne' ? d.nameNe || d.name : d.name}
                  </h3>
                  <p className="text-sm text-[#64748B] dark:text-slate-400 line-clamp-2 mt-1">{d.summary}</p>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Sample Route Tabbed Timeline */}
        {selected && (
          <section className="space-y-6 border-t border-[#E5E7EB] dark:border-[#1C3554] pt-12">
            <V2SectionHeading title={`${t('travel.sampleRoute')}: ${locale === 'ne' ? selected.nameNe || selected.name : selected.name}`} />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 space-y-4">
                <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#0D223B]">
                  <V2ResilientImg src={selected.coverImage} alt={selected.name} className="w-full h-full object-cover" />
                </div>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554]">
                    <p className="text-[11px] text-[#64748B]">Duration</p>
                    <p className="text-sm font-bold text-[#0B1930] dark:text-white">{selected.duration || '—'}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554]">
                    <p className="text-[11px] text-[#64748B]">Difficulty</p>
                    <p className="text-sm font-bold text-[#0B1930] dark:text-white">{selected.difficulty || '—'}</p>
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
                    {(selected.itinerary || []).map((day) => (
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
                    ))}
                  </div>
                )}

                {routeTab === 'budget' && (
                  <div className="divide-y divide-[#E5E7EB] dark:divide-[#1C3554] bg-white dark:bg-[#0D223B] rounded-xl border border-[#E5E7EB] dark:border-[#1C3554] px-5">
                    {(selected.budget || []).length === 0 ? (
                      <p className="py-6 text-sm text-[#64748B]">Budget details can be added in Admin → Travel Manager.</p>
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

        {(v2Config.assets.travelPanoramaUrl || v2Config.assets.travelCliffPhotoUrl || v2Config.assets.travelLakePhotoUrl) && (
          <section className="space-y-6 border-t border-[#E5E7EB] dark:border-[#1C3554] pt-12">
            <V2SectionHeading title={locale === 'ne' ? 'यात्राका विशेष झलकहरू' : 'Field Frames'} />
            {v2Config.assets.travelPanoramaUrl && (
              <div className="rounded-2xl overflow-hidden bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] shadow-sm">
                <V2ResilientImg
                  src={v2Config.assets.travelPanoramaUrl}
                  alt={v2Config.imageFraming?.travelPanoramaUrl?.altText || 'Warm light sweeping over a rocky ridge'}
                  className="w-full h-36 sm:h-48 object-cover"
                />
              </div>
            )}
            {(v2Config.assets.travelCliffPhotoUrl || v2Config.assets.travelLakePhotoUrl) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {v2Config.assets.travelCliffPhotoUrl && (
                  <Link href="/gallery/kalinchok-january-2026" className="group rounded-2xl overflow-hidden border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] flex flex-col">
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#0D223B]">
                      <V2ResilientImg
                        src={v2Config.assets.travelCliffPhotoUrl}
                        alt={v2Config.imageFraming?.travelCliffPhotoUrl?.altText || 'Late light on a rocky slope'}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="p-4">
                      <p className="text-xs font-semibold text-[#FF7000] uppercase tracking-wider">Kalinchok</p>
                      <p className="font-v2-serif font-bold text-base text-[#0B1930] dark:text-white mt-0.5">
                        School visit to Kalinchok, 17–18 January 2026
                      </p>
                    </div>
                  </Link>
                )}
                {v2Config.assets.travelLakePhotoUrl && (
                  <Link href="/gallery" className="group rounded-2xl overflow-hidden border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] flex flex-col">
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#0D223B]">
                      <V2ResilientImg
                        src={v2Config.assets.travelLakePhotoUrl}
                        alt={v2Config.imageFraming?.travelLakePhotoUrl?.altText || 'Paddling on a lake'}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="p-4">
                      <p className="text-xs font-semibold text-[#FF7000] uppercase tracking-wider">Travel Highlight</p>
                      <p className="font-v2-serif font-bold text-base text-[#0B1930] dark:text-white mt-0.5">Lake</p>
                    </div>
                  </Link>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
