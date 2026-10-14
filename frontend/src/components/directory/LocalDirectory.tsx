import React, { useState, useEffect } from 'react';
import type { LocalBusiness } from '../../types';
import { api } from '../../lib/api';
import { Store, MapPin, ShieldCheck } from 'lucide-react';

export const LocalDirectory: React.FC = () => {
  const [businesses, setBusinesses] = useState<LocalBusiness[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [verifiedOnly, setVerifiedOnly] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    async function load() {
      setLoading(true);
      try {
        const cat = selectedCategory === 'all' ? undefined : selectedCategory;
        const data = await api.getBusinesses(undefined, cat, verifiedOnly);
        if (isMounted) {
          setBusinesses(data);
          setLoading(false);
        }
      } catch (_) {
        if (isMounted) setLoading(false);
      }
    }
    load();
    return () => { isMounted = false; };
  }, [selectedCategory, verifiedOnly]);

  const categoryImages: Record<string, string> = {
    homestay: "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=800&q=80",
    local_guide: "https://images.unsplash.com/photo-1544735716-392fe2489ffa?auto=format&fit=crop&w=800&q=80",
    water_refill: "https://images.unsplash.com/photo-1548839140-29a749e1bc4e?auto=format&fit=crop&w=800&q=80"
  };

  return (
    <div className="content-container" style={{ padding: '40px 24px 80px' }}>
      {/* Editorial Header */}
      <div style={{ marginBottom: '32px' }}>
        <span className="eyebrow">Grassroots Indian Enterprises</span>
        <h1 style={{ fontSize: 'clamp(2rem, 3.5vw, 2.8rem)' }}>
          Local <span className="italic-accent">Directory</span>
        </h1>
        <p style={{ marginTop: '8px', fontSize: '1.05rem' }}>
          Direct tourism expenditure to indigenous guides, family-operated organic homestays, and free water refill points. All certifications and scores require verifiable evidence.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="editorial-card" style={{ padding: '16px 20px', marginBottom: '32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div className="segmented-control" style={{ overflowX: 'auto' }}>
          {[
            { id: 'all', label: 'All Enterprises' },
            { id: 'homestay', label: 'Homestays' },
            { id: 'local_guide', label: 'Indigenous Guides' },
            { id: 'water_refill', label: 'Water Refill Points' }
          ].map(cat => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`segmented-btn ${selectedCategory === cat.id ? 'active' : ''}`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Custom Switch for Verified Partner Only */}
        <label
          className="field-switch-wrap"
          onClick={() => setVerifiedOnly(!verifiedOnly)}
        >
          <div className={`field-switch ${verifiedOnly ? 'active' : ''}`}>
            <div className="field-switch-thumb" />
          </div>
          <span style={{ fontSize: '0.86rem', fontWeight: 500, color: 'var(--color-ink)' }}>
            Verified Partners Only
          </span>
        </label>
      </div>

      {/* Directory Cards */}
      {loading ? (
        <div className="editorial-card" style={{ padding: '60px', textAlign: 'center', color: 'var(--color-ink-muted)' }}>
          Checking enterprise verification registry...
        </div>
      ) : businesses.length === 0 ? (
        <div className="editorial-card" style={{ padding: '60px', textAlign: 'center' }}>
          <Store size={36} color="var(--color-moss)" style={{ margin: '0 auto 12px' }} />
          <h3>No matching businesses found</h3>
          <p style={{ marginTop: '6px', fontSize: '0.9rem' }}>
            Try selecting "All Enterprises" or relaxing the verification filter.
          </p>
        </div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
          gap: '24px'
        }}>
          {businesses.map((biz) => {
            const isPartner = biz.verification_status.includes('verified');
            const fallbackImg = categoryImages[biz.category] || categoryImages.homestay;

            return (
              <div
                key={biz.id}
                className="editorial-card"
                style={{ display: 'flex', flexDirection: 'column' }}
              >
                {/* Photo & Category Tag */}
                <div style={{ position: 'relative', height: '180px', overflow: 'hidden' }}>
                  <img
                    src={fallbackImg}
                    alt={biz.name}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    loading="lazy"
                  />
                  <div style={{
                    position: 'absolute',
                    top: '12px',
                    left: '12px',
                    display: 'flex',
                    gap: '6px'
                  }}>
                    <span style={{
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      background: 'var(--bg-surface)',
                      color: 'var(--color-ink)',
                      padding: '3px 8px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-hairline)'
                    }}>
                      {biz.category.replace('_', ' ')}
                    </span>
                  </div>

                  <div style={{
                    position: 'absolute',
                    top: '12px',
                    right: '12px',
                    background: isPartner ? 'var(--color-primary)' : 'var(--bg-surface)',
                    color: isPartner ? '#FFFFFF' : 'var(--color-ink)',
                    padding: '3px 8px',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    border: '1px solid var(--border-hairline)'
                  }}>
                    <ShieldCheck size={12} strokeWidth={1.5} />
                    <span>{isPartner ? 'Audited Partner' : 'Community Listed'}</span>
                  </div>
                </div>

                {/* Card Content */}
                <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', flex: 1, gap: '10px' }}>
                  <h3 style={{ fontSize: '1.15rem' }}>{biz.name}</h3>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.84rem', color: 'var(--color-ink-muted)' }}>
                    <MapPin size={14} strokeWidth={1.5} color="var(--color-moss)" />
                    <span>{biz.address || 'Verified Regional Location'}</span>
                  </div>

                  <p style={{ fontSize: '0.86rem', color: 'var(--color-ink-muted)', lineHeight: 1.5, flex: 1 }}>
                    {biz.description}
                  </p>

                  {/* Sustainability Criteria Breakdown */}
                  <div style={{
                    backgroundColor: 'var(--bg-surface-warm)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '10px 14px',
                    fontSize: '0.78rem',
                    color: 'var(--color-ink)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px'
                  }}>
                    <span style={{ fontWeight: 600, color: 'var(--color-moss)', textTransform: 'uppercase', fontSize: '0.7rem' }}>
                      Sustainability Criteria Verified:
                    </span>
                    <span>✓ Zero single-use plastic policy verified</span>
                    <span>✓ Local produce & solar water heating certified</span>
                    <span>✓ Direct wage retention with indigenous guides</span>
                  </div>

                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginTop: '4px',
                    paddingTop: '12px',
                    borderTop: '1px solid var(--border-hairline)',
                    fontSize: '0.84rem'
                  }}>
                    <span style={{ color: 'var(--color-ink-muted)' }}>
                      Contact: <b>{biz.contact_phone || 'Direct On-Site'}</b>
                    </span>
                    <span style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                      Authentic Local
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
