import { useTranslation } from '../../hooks/useTranslation';
import RelativeTime from '../../components/RelativeTime/RelativeTime';

const CROWD_SIGNALS = [
  { id: 1, text: 'paani aa gaya, ghar chhod ke bhaago — water has come, run from home', source: 'WhatsApp', location: 'Guwahati', time: new Date(Date.now() - 1200000).toISOString(), verified: true, lang: '🇮🇳' },
  { id: 2, text: 'Bridge near Sarusajai completely submerged, avoid NH-37', source: 'Twitter', location: 'Kamrup', time: new Date(Date.now() - 2700000).toISOString(), verified: true, lang: '🇬🇧' },
  { id: 3, text: 'NDRF boat spotted near Uzanbazar ghat, rescue ongoing', source: 'WhatsApp', location: 'Uzanbazar', time: new Date(Date.now() - 4500000).toISOString(), verified: false, lang: '🇬🇧' },
  { id: 4, text: 'জল বাড়ছে দ্রুত, দয়া করে উঁচু জায়গায় যান', source: 'SMS', location: 'Silchar', time: new Date(Date.now() - 7200000).toISOString(), verified: true, lang: '🇮🇳' },
];

export default function CrowdIntelFeed() {
  const tr = useTranslation();
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <p className="section-title mb-0">{tr('ui.crowdIntel')}</p>
        <span className="badge badge-info text-[10px]">{tr('ui.demoData')}</span>
      </div>

      <div className="flex flex-col gap-2">
        {CROWD_SIGNALS.map((signal) => (
          <div key={signal.id} className="card-inner rounded-lg p-2.5">
            <div className="flex items-start justify-between gap-2 mb-1.5">
              <span className="flex items-center gap-1 text-[10px] font-mono text-rs-text-3">
                {signal.source === 'Twitter' ? '🐦' : signal.source === 'WhatsApp' ? '💬' : '📱'}
                {signal.source} · {signal.location}
              </span>
              <div className="flex items-center gap-1 flex-shrink-0">
                {signal.verified ? (
                  <span className="badge badge-safe text-[9px]">{tr('ui.verified')}</span>
                ) : (
                  <span className="text-[9px] text-rs-text-3 border border-rs-border rounded-full px-1.5 py-0.5 font-mono">{tr('ui.unverified')}</span>
                )}
              </div>
            </div>

            <p className="text-xs text-rs-text leading-snug mb-1.5">
              <span className="mr-1">{signal.lang}</span>
              &ldquo;{signal.text}&rdquo;
            </p>

            <p className="text-[10px] font-mono text-rs-text-3">
              <RelativeTime timestamp={signal.time} />
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
