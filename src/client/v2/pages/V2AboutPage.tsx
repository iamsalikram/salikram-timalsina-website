import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Camera,
  Compass,
  Download,
  GraduationCap,
  Mail,
  Mountain,
  PenTool,
  Users,
} from 'lucide-react';
import { DEFAULT_V2_SITE_CONFIG } from '../../../shared/v2Defaults';
import { resolveSiteIdentity } from '../../../shared/v2Identity';
import type { V2SiteConfig } from '../../../shared/v2Types';
import { useV2I18n } from '../../i18n/v2I18n';
import { Link } from '../../router';
import { V2Signature } from '../components/V2BrandMark';
import { V2HeroBanner, V2ResilientImg, V2SectionHeading } from '../components/V2EditorialUI';

function MilestoneIcon({ icon }: { icon: string }) {
  switch (icon) {
    case 'education':
      return <GraduationCap className="w-5 h-5" />;
    case 'teaching':
      return <Users className="w-5 h-5" />;
    case 'writing':
      return <BookOpen className="w-5 h-5" />;
    case 'photography':
      return <Camera className="w-5 h-5" />;
    default:
      return <Mountain className="w-5 h-5" />;
  }
}

export function V2AboutPage({ v2Config }: { v2Config: V2SiteConfig }) {
  const { locale, t } = useV2I18n();
  const ab = v2Config.about;
  const identity = resolveSiteIdentity(v2Config, undefined, locale);
  const valleyStripSrc =
    ab.valleyStripImage && ab.valleyStripImage !== DEFAULT_V2_SITE_CONFIG.about.valleyStripImage
      ? ab.valleyStripImage
      : identity.valleyFooterStripUrl || ab.valleyStripImage;

  return (
    <div>
      <V2HeroBanner
        image={ab.bannerImage}
        eyebrow={t('about.eyebrow')}
        title={t('about.title')}
        subtitle={t('about.subtitle')}
        heightClass="min-h-[260px] sm:min-h-[300px]"
      />

      {/* Profile Split */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#0D223B] shadow-md">
              <V2ResilientImg
                src={ab.profileImage}
                alt={identity.displayPersonalName}
                className="w-full h-full object-cover object-top"
              />
            </div>
          </div>

          <div className="lg:col-span-7 lg:border-l lg:border-[#E5E7EB] lg:dark:border-[#1C3554] lg:pl-10 space-y-5">
            <p className="text-xs font-bold tracking-[0.2em] text-[#FF7000] uppercase">
              {locale === 'ne' ? 'नमस्ते,' : 'NAMASTE,'}
            </p>
            <h2 className="font-v2-serif font-bold text-3xl sm:text-4xl text-[#0B1930] dark:text-white leading-tight">
              {locale === 'ne' ? `म ${identity.displayPersonalName} हुँ` : `I'm ${identity.displayPersonalName}`}
            </h2>
            <p className="text-[15px] sm:text-base leading-relaxed text-[#374151] dark:text-slate-300 max-w-2xl">
              {locale === 'ne' ? ab.bioNe : ab.bio}
            </p>
            <V2Signature
              customUrl={identity.signatureUrl}
              name={identity.displayPersonalName}
              color="currentColor"
              className="w-40 h-11 text-[#081B32] dark:text-white"
            />
            {ab.cvUrl ? (
              <a
                href={ab.cvUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>{t('about.downloadCv')}</span>
              </a>
            ) : (
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold transition-colors"
              >
                <Mail className="w-4 h-4" />
                <span>{t('about.contactMe')}</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Journey Timeline | Supporting Photos, Skills, Passions, Let's Connect */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-[#E5E7EB] dark:border-[#1C3554]">
        <V2SectionHeading
          title={t('about.myJourney')}
          subtitle={
            locale === 'ne'
              ? 'सिकाइ, शिक्षण, लेखन र फोटोग्राफीको सरल यात्रा।'
              : 'A simple path of learning, teaching, writing and seeing the world through a camera.'
          }
          className="mb-10"
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
          {/* Vertical Orange Timeline */}
          <div className="lg:col-span-6 relative">
            <div className="absolute left-6 top-3 bottom-3 w-[2px] bg-[#FF7000]/45" aria-hidden="true" />
            <div className="space-y-8">
              {ab.milestones.map((m) => (
                <div key={m.id} className="relative pl-16 pb-6 border-b border-[#E5E7EB] dark:border-[#1C3554] last:border-b-0">
                  <span className="absolute left-0 top-0 w-12 h-12 rounded-full bg-white dark:bg-[#0D223B] border-2 border-[#FF7000] text-[#FF7000] flex items-center justify-center shadow-xs">
                    <MilestoneIcon icon={m.icon} />
                  </span>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
                    <h3 className="font-v2-serif font-bold text-xl text-[#0B1930] dark:text-white">
                      {locale === 'ne' ? m.titleNe || m.title : m.title}
                    </h3>
                    <span className="text-xs font-semibold text-[#FF7000]">{m.period}</span>
                  </div>
                  <p className="font-v2-serif italic text-sm text-[#374151] dark:text-slate-300 mb-1.5">
                    {m.subtitle}
                  </p>
                  <p className="text-sm leading-relaxed text-[#64748B] dark:text-slate-400">
                    {m.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column */}
          <div className="lg:col-span-6 space-y-8">
            <div className="grid grid-cols-2 gap-4">
              {ab.secondaryImage1 && (
                <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#0D223B]">
                  <V2ResilientImg src={ab.secondaryImage1} alt="Holding Nepal's flag against snowy peaks" className="w-full h-full object-cover" />
                </div>
              )}
              {ab.secondaryImage2 && (
                <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[#0D223B]">
                  <V2ResilientImg src={ab.secondaryImage2} alt="Balancing a football on the court" className="w-full h-full object-cover" />
                </div>
              )}
            </div>

            <div className="space-y-4">
              <V2SectionHeading title={t('about.mySkills')} />
              <div className="flex flex-wrap gap-3">
                {ab.skills.map((skill, idx) => (
                  <div
                    key={skill}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-sm font-medium text-[#0B1930] dark:text-white"
                  >
                    {idx % 3 === 0 ? (
                      <PenTool className="w-4 h-4 text-[#FF7000]" />
                    ) : idx % 3 === 1 ? (
                      <Camera className="w-4 h-4 text-[#FF7000]" />
                    ) : (
                      <Compass className="w-4 h-4 text-[#FF7000]" />
                    )}
                    <span>{skill}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <V2SectionHeading title={t('about.myPassions')} />
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 divide-x-0 sm:divide-x divide-[#E5E7EB] dark:divide-[#1C3554]">
                {ab.passions.map((p) => (
                  <div key={p.label} className="flex flex-col items-center text-center gap-1.5 px-2 py-2">
                    <Mountain className="w-5 h-5 text-[#FF7000]" />
                    <span className="text-xs font-medium text-[#0B1930] dark:text-slate-200">
                      {locale === 'ne' ? p.labelNe || p.label : p.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Warm Orange-tinted Connect CTA Card */}
            <div className="bg-[#FFF1E5] dark:bg-[#0D223B] border border-[#FF7000]/25 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="font-v2-serif font-bold text-xl text-[#0B1930] dark:text-white flex items-center gap-2">
                  <Mail className="w-5 h-5 text-[#FF7000]" />
                  <span>{t('about.letsConnect')}</span>
                </h3>
                <p className="text-sm text-[#374151] dark:text-slate-300">
                  Have a question, idea or collaboration in mind?
                </p>
              </div>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                <span>{t('about.contactMe')}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Panoramic Valley Strip */}
      {valleyStripSrc && (
        <div className="w-full h-36 sm:h-44 overflow-hidden mt-8">
          <V2ResilientImg src={valleyStripSrc} alt="A path along the crest of a ridge in Kalinchok" className="w-full h-full object-cover" />
        </div>
      )}
    </div>
  );
}
