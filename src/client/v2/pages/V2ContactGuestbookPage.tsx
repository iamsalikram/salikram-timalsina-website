import React, { useState } from 'react';
import { ArrowRight, Mail, MapPin, MessageSquare, X } from 'lucide-react';
import type { SiteSettings } from '../../../shared/types';
import { resolveSiteIdentity } from '../../../shared/v2Identity';
import type { GuestbookEntryRecord, V2SiteConfig } from '../../../shared/v2Types';
import { submitContact } from '../../api';
import { TurnstileWidget } from '../../components/TurnstileWidget';
import { useV2I18n } from '../../i18n/v2I18n';
import { submitGuestbookEntry } from '../../v2Api';
import {
  V2HeroBanner,
  V2InlineNewsletter,
  V2ResilientImg,
  V2SectionHeading,
  V2SocialLinksRow,
} from '../components/V2EditorialUI';

function initialsOf(name: string) {
  return (name || 'R')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export function V2ContactGuestbookPage({
  settings,
  v2Config,
  guestbook,
  turnstileSiteKey,
  previewBlocked = false,
}: {
  settings: SiteSettings;
  v2Config: V2SiteConfig;
  guestbook: GuestbookEntryRecord[];
  turnstileSiteKey?: string;
  previewBlocked?: boolean;
}) {
  const { locale } = useV2I18n();
  const identity = resolveSiteIdentity(v2Config, settings, locale);
  const publicEmail = identity.publicContactEmail;

  // Contact form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('General Inquiry');
  const [message, setMessage] = useState('');
  const [token, setToken] = useState('');
  const [sending, setSending] = useState(false);
  const [contactStatus, setContactStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Guestbook modal state
  const [gbOpen, setGbOpen] = useState(false);
  const [gbName, setGbName] = useState('');
  const [gbEmail, setGbEmail] = useState('');
  const [gbLocation, setGbLocation] = useState('');
  const [gbMessage, setGbMessage] = useState('');
  const [gbToken, setGbToken] = useState('');
  const [gbBusy, setGbBusy] = useState(false);
  const [gbNotice, setGbNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const approvedEntries = guestbook.filter((g) => g.status === 'approved');

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (previewBlocked) {
      setContactStatus({ kind: 'ok', text: 'Preview Mode: sending real emails is disabled.' });
      return;
    }
    setSending(true);
    setContactStatus(null);
    try {
      const res = await submitContact({
        name: name.trim(),
        email: email.trim(),
        subject,
        category: subject,
        message: message.trim(),
        turnstileToken: token || undefined,
      });
      setContactStatus({
        kind: 'ok',
        text: res.referenceNumber
          ? `${res.message || 'Thank you! Your message was received.'} (Ref: ${res.referenceNumber})`
          : res.message || 'Thank you! Your message was received.',
      });
      setName('');
      setEmail('');
      setMessage('');
    } catch (err) {
      setContactStatus({ kind: 'err', text: (err as Error).message || 'Could not send message.' });
    } finally {
      setSending(false);
    }
  };

  const handleGuestbookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (previewBlocked) {
      setGbNotice({ kind: 'ok', text: 'Preview Mode: guestbook submissions are disabled.' });
      return;
    }
    setGbBusy(true);
    setGbNotice(null);
    try {
      const res = await submitGuestbookEntry({
        name: gbName.trim(),
        email: gbEmail.trim() || undefined,
        location: gbLocation.trim() || undefined,
        message: gbMessage.trim(),
        turnstileToken: gbToken || undefined,
      });
      setGbNotice({ kind: 'ok', text: res.message || 'Submitted for moderation. Thank you!' });
      setGbName('');
      setGbEmail('');
      setGbLocation('');
      setGbMessage('');
    } catch (err) {
      setGbNotice({ kind: 'err', text: (err as Error).message || 'Could not submit guestbook note.' });
    } finally {
      setGbBusy(false);
    }
  };

  return (
    <div className="bg-[#FCFBF9] dark:bg-[#071526]">
      <V2HeroBanner
        image={v2Config.assets.contactBanner}
        eyebrow={locale === 'ne' ? 'सम्पर्क र अतिथि पुस्तिका' : 'CONTACT & GUESTBOOK'}
        title={locale === 'ne' ? 'सम्पर्क गर्नुहोस्' : 'Get in Touch'}
        subtitle={
          locale === 'ne'
            ? 'मलाई सन्देश लेख्नुहोस्, विचार साझा गर्नुहोस् वा अतिथि पुस्तिकामा नोट छोड्नुहोस्।'
            : 'Write to me, share your thoughts, or leave a note in the guestbook.'
        }
        heightClass="min-h-[260px] sm:min-h-[320px]"
      />

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-14">
        {/* Top 2-column Contact grid matching reference 13 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-6 space-y-6">
            <div className="rounded-2xl overflow-hidden shadow-md border border-[#E5E7EB] dark:border-[#1C3554] aspect-[4/3]">
              <V2ResilientImg
                src={identity.contactPhotoUrl}
                alt={identity.displayPersonalName}
                className="w-full h-full object-cover object-top"
              />
            </div>

            <div className="space-y-4">
              <V2SectionHeading title={locale === 'ne' ? 'सम्पर्कमा रहनुहोस्' : 'Get in Touch'} />
              <p className="text-sm sm:text-base text-[#374151] dark:text-slate-300 leading-relaxed max-w-md">
                {locale === 'ne'
                  ? 'सुझाव, सहकार्य वा नमस्ते भन्नको लागि मलाई सिधै लेख्न सक्नुहुन्छ।'
                  : "I'd love to hear from you — for a note, a collaboration, or just to say hello."}
              </p>

              <a
                href={`mailto:${publicEmail}`}
                className="inline-flex items-center gap-3 text-base sm:text-lg font-v2-serif font-bold text-[#0B1930] dark:text-white hover:text-[#FF7000] transition-colors"
              >
                <span className="w-9 h-9 rounded-lg bg-[#FFF1E5] dark:bg-[#FF7000]/15 text-[#FF7000] flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5" />
                </span>
                <span>{publicEmail}</span>
              </a>

              <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#1C3554] space-y-2">
                <p className="text-[11px] font-bold tracking-[0.16em] uppercase text-[#64748B] dark:text-slate-400">
                  {locale === 'ne' ? 'सामाजिक सञ्जालमा जोडिनुहोस्' : 'CONNECT WITH ME'}
                </p>
                <V2SocialLinksRow links={settings.socialLinks} />
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 lg:border-l lg:border-[#E5E7EB] dark:lg:border-[#1C3554] lg:pl-10 space-y-5">
            <V2SectionHeading
              title={locale === 'ne' ? 'मलाई सन्देश पठाउनुहोस्' : 'Send Me a Message'}
            />
            <p className="text-sm text-[#64748B] dark:text-slate-400">
              {locale === 'ne'
                ? 'तलको फारम भरेर सन्देश पठाउनुहोस्। म सकेसम्म चाँडो जवाफ दिनेछु।'
                : "Use the form below to get in touch. I'll respond as soon as I can."}
            </p>

            <form onSubmit={handleContactSubmit} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-[#0B1930] dark:text-white">
                  {locale === 'ne' ? 'नाम' : 'Name'} <span className="text-[#FF7000]">*</span>
                </span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={locale === 'ne' ? 'तपाईंको पूरा नाम' : 'Your full name'}
                  className="w-full px-4 py-2.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-sm text-[#0B1930] dark:text-white placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#FF7000]/40"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-[#0B1930] dark:text-white">
                  {locale === 'ne' ? 'इमेल' : 'Email'} <span className="text-[#FF7000]">*</span>
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={locale === 'ne' ? 'तपाईंको इमेल ठेगाना' : 'Your email address'}
                  className="w-full px-4 py-2.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-sm text-[#0B1930] dark:text-white placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#FF7000]/40"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-[#0B1930] dark:text-white">
                  {locale === 'ne' ? 'विषय' : 'Subject'} <span className="text-[#FF7000]">*</span>
                </span>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-sm text-[#0B1930] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF7000]/40"
                >
                  <option value="General Inquiry">{locale === 'ne' ? 'सामान्य सोधपुछ' : 'General Inquiry'}</option>
                  <option value="Educational Collaboration">{locale === 'ne' ? 'शैक्षिक सहकार्य' : 'Educational Collaboration'}</option>
                  <option value="Writing & Publications">{locale === 'ne' ? 'लेखन तथा प्रकाशन' : 'Writing & Publications'}</option>
                  <option value="Photography & Travel">{locale === 'ne' ? 'फोटोग्राफी र यात्रा' : 'Photography & Travel'}</option>
                  <option value="Feedback">{locale === 'ne' ? 'प्रतिक्रिया' : 'Feedback'}</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-semibold text-[#0B1930] dark:text-white">
                  {locale === 'ne' ? 'सन्देश' : 'Message'} <span className="text-[#FF7000]">*</span>
                </span>
                <textarea
                  required
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={locale === 'ne' ? 'तपाईंको सन्देश यहाँ लेख्नुहोस्...' : 'Write your message here...'}
                  className="w-full px-4 py-2.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#0D223B] text-sm text-[#0B1930] dark:text-white placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#FF7000]/40 resize-y"
                />
              </label>

              {turnstileSiteKey && !previewBlocked && (
                <TurnstileWidget siteKey={turnstileSiteKey} action="contact" onToken={setToken} />
              )}

              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                <span>{sending ? (locale === 'ne' ? 'पठाइँदैछ...' : 'Sending...') : locale === 'ne' ? 'सन्देश पठाउनुहोस्' : 'Send message'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {contactStatus && (
                <p
                  className={`text-xs font-medium px-3 py-2 rounded-lg ${
                    contactStatus.kind === 'err'
                      ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {contactStatus.text}
                </p>
              )}
            </form>
          </div>
        </div>

        {/* Guestbook Section */}
        <div className="pt-10 border-t border-[#E5E7EB] dark:border-[#1C3554] space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <V2SectionHeading
              title={locale === 'ne' ? 'अतिथि पुस्तिका' : 'Guestbook'}
              subtitle={
                locale === 'ne'
                  ? 'पाठक, सहयात्री र साथीहरूका अनुभूति र सन्देशहरू।'
                  : 'Notes from readers, fellow travelers, and friends.'
              }
            />
            <button
              type="button"
              onClick={() => {
                setGbNotice(null);
                setGbOpen(true);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-sm font-semibold transition-colors shrink-0"
            >
              <MessageSquare className="w-4 h-4" />
              <span>{locale === 'ne' ? 'नोट छोड्नुहोस्' : 'Leave a note'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {approvedEntries.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] p-8 text-center text-sm text-[#64748B] dark:text-slate-400">
              {locale === 'ne'
                ? 'अहिले कुनै स्वीकृत अतिथि सन्देश छैन। पहिलो नोट तपाईंले छोड्न सक्नुहुन्छ।'
                : 'No approved guestbook notes yet. Leave the first note — all entries are reviewed before publishing.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 divide-y md:divide-y-0 md:divide-x divide-[#E5E7EB] dark:divide-[#1C3554]">
              {approvedEntries.map((entry) => (
                <article key={entry.id} className="pt-4 md:pt-0 md:pl-6 first:pl-0 first:pt-0 flex items-start gap-4">
                  <div className="w-12 h-12 rounded-full bg-[#081B32] text-white font-v2-serif font-bold text-sm flex items-center justify-center shrink-0 overflow-hidden">
                    {entry.avatarUrl ? (
                      <V2ResilientImg src={entry.avatarUrl} alt={entry.name} className="w-full h-full object-cover" />
                    ) : (
                      <span>{initialsOf(entry.name)}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <h3 className="font-v2-serif font-bold text-base text-[#0B1930] dark:text-white">{entry.name}</h3>
                        {entry.location && (
                          <p className="text-xs text-[#64748B] dark:text-slate-400 inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            <span>{entry.location}</span>
                          </p>
                        )}
                      </div>
                      <span className="text-xs text-[#64748B] dark:text-slate-400 shrink-0">
                        {entry.createdAt.slice(0, 10)}
                      </span>
                    </div>
                    <p className="text-sm text-[#374151] dark:text-slate-300 leading-relaxed">{entry.message}</p>
                    {entry.adminReply && (
                      <div className="mt-2 pl-3 border-l-2 border-[#FF7000] text-xs text-[#0B1930] dark:text-slate-200 bg-[#FFF1E5]/50 dark:bg-[#FF7000]/10 py-1.5 pr-2 rounded-r">
                        <strong className="text-[#FF7000]">{identity.firstName}:</strong> {entry.adminReply}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Full-width mountain Newsletter bar matching reference 13 */}
      <section className="relative overflow-hidden py-12">
        <V2ResilientImg
          src={v2Config.assets.homepageHero}
          alt="Newsletter mountain backdrop"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-[#081B32]/72" aria-hidden="true" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-lg text-white">
            <p className="text-xs font-bold tracking-[0.18em] text-[#FF9E44] uppercase">
              {locale === 'ne' ? 'समाचारपत्र' : 'NEWSLETTER'}
            </p>
            <h2 className="font-v2-serif font-bold text-3xl sm:text-4xl mt-1">
              {locale === 'ne' ? 'अपडेटमा जोडिनुहोस्' : 'Stay in the Loop'}
            </h2>
            <p className="font-v2-serif italic text-sm sm:text-base text-slate-200 mt-1.5">
              {locale === 'ne'
                ? 'नयाँ लेख, यात्रा कथा, तस्बिर र शैक्षिक सामग्री सिधै इमेलमा प्राप्त गर्नुहोस्।'
                : 'Get new articles, travel stories, photography and updates directly in your inbox.'}
            </p>
          </div>
          <div className="w-full max-w-md">
            <V2InlineNewsletter turnstileSiteKey={turnstileSiteKey} previewBlocked={previewBlocked} />
          </div>
        </div>
      </section>

      {/* Leave a Note Modal */}
      {gbOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Leave a guestbook note">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0D223B] border border-[#E5E7EB] dark:border-[#1C3554] shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-v2-serif font-bold text-xl text-[#0B1930] dark:text-white">
                {locale === 'ne' ? 'अतिथि पुस्तिकामा नोट छोड्नुहोस्' : 'Leave a Guestbook Note'}
              </h3>
              <button
                type="button"
                onClick={() => setGbOpen(false)}
                aria-label="Close modal"
                className="p-1 text-[#64748B] hover:text-[#0B1930] dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              {locale === 'ne'
                ? 'तपाईंको इमेल सार्वजनिक देखाइँदैन। प्रशासकको स्वीकृतिपछि मात्र नोट प्रकाशित हुन्छ।'
                : 'Your email is kept private. Entries appear publicly after administrator approval.'}
            </p>
            <form onSubmit={handleGuestbookSubmit} className="space-y-3">
              <input
                type="text"
                required
                value={gbName}
                onChange={(e) => setGbName(e.target.value)}
                placeholder={locale === 'ne' ? 'तपाईंको नाम *' : 'Your name *'}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#081B32] text-sm text-[#0B1930] dark:text-white"
              />
              <input
                type="email"
                value={gbEmail}
                onChange={(e) => setGbEmail(e.target.value)}
                placeholder={locale === 'ne' ? 'इमेल (गोप्य राखिनेछ)' : 'Email (optional, kept private)'}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#081B32] text-sm text-[#0B1930] dark:text-white"
              />
              <input
                type="text"
                value={gbLocation}
                onChange={(e) => setGbLocation(e.target.value)}
                placeholder={locale === 'ne' ? 'स्थान (उदा. काठमाडौँ, नेपाल)' : 'Location (e.g. Pokhara, Nepal)'}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#081B32] text-sm text-[#0B1930] dark:text-white"
              />
              <textarea
                required
                rows={4}
                value={gbMessage}
                onChange={(e) => setGbMessage(e.target.value)}
                placeholder={locale === 'ne' ? 'तपाईंको सन्देश...' : 'Write your note...'}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] bg-white dark:bg-[#081B32] text-sm text-[#0B1930] dark:text-white"
              />
              {turnstileSiteKey && !previewBlocked && (
                <TurnstileWidget siteKey={turnstileSiteKey} action="guestbook" onToken={setGbToken} />
              )}
              {gbNotice && (
                <p className={`text-xs font-medium ${gbNotice.kind === 'err' ? 'text-red-600' : 'text-emerald-600'}`}>
                  {gbNotice.text}
                </p>
              )}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setGbOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#D2D5DA] dark:border-[#1C3554] text-xs font-semibold text-[#374151] dark:text-slate-300"
                >
                  {locale === 'ne' ? 'बन्द गर्नुहोस्' : 'Close'}
                </button>
                <button
                  type="submit"
                  disabled={gbBusy}
                  className="px-5 py-2 rounded-lg bg-[#FF7000] hover:bg-[#DE5800] text-white text-xs font-semibold disabled:opacity-60"
                >
                  {gbBusy ? '...' : locale === 'ne' ? 'पेश गर्नुहोस्' : 'Submit note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
