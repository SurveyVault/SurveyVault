import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, onSnapshot, doc } from 'firebase/firestore';
import { db } from '../../services/firebase';
import { ArrowLeft, Search, X, Sparkles, ArrowRight } from 'lucide-react';

const FALLBACK_CATEGORY = 'General Services';
const SUBSCRIPTIONS_CATEGORY = 'Subscriptions';
const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1541888081622-5a24cb4af262?auto=format&fit=crop&w=800&q=80';

function ServiceCard({ service, onOpen }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface text-left shadow-subtle transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
    >
      <div className="relative h-36 w-full overflow-hidden bg-gradient-to-br from-slate-100 to-slate-200">
        <img
          src={service.image || FALLBACK_IMAGE}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          onError={(event) => { event.currentTarget.style.display = 'none'; }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-slate-900/10 to-transparent" />
        <span className="absolute left-3 top-3 max-w-[calc(100%-1.5rem)] truncate rounded-full bg-surface/95 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-foreground shadow-sm backdrop-blur">
          {service.category}
        </span>
        <span className="absolute bottom-3 left-3 flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-surface/90 text-xl shadow-lg backdrop-blur-sm transition-transform duration-300 group-hover:scale-105">
          {service.icon || '📍'}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-base font-bold tracking-tight text-foreground font-sora md:text-lg">
          {service.label}
        </h3>
        {service.label_te && (
          <p className="mt-0.5 text-xs font-medium text-muted-foreground">
            {service.label_te}
          </p>
        )}
        <p className="mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-muted-foreground">
          {service.desc || 'Tap to view details and start a request for this service.'}
        </p>
        <span className="mt-4 inline-flex items-center gap-1.5 border-t border-border/60 pt-3 text-xs font-bold text-primary">
          View details
          <ArrowRight strokeWidth={2.5} className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
        </span>
      </div>
    </button>
  );
}

export default function Services() {
  const navigate = useNavigate();
  const [services, setServices] = useState([]);
  const [categories, setCategories] = useState(['General Services', 'Premium & Support']);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState('All');
  const [search, setSearch] = useState('');

  // Fetch admin-defined categories
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'service_categories'), (docSnap) => {
      if (docSnap.exists() && Array.isArray(docSnap.data().categories)) {
        setCategories(docSnap.data().categories);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'services'));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map(d => {
        const service = { id: d.id, ...d.data() };
        if (service.id === 'call_experts') {
          service.isCustomRoute = true;
          service.route = '/client/call-experts';
          if (!service.image) {
            service.image = 'https://images.unsplash.com/photo-1598257006458-087169a1f08d?auto=format&fit=crop&w=800&q=80';
          }
        }
        return service;
      });

      // Subscriptions is surfaced as a service card without changing its route.
      data.push({
        id: 'subscriptions_virtual',
        label: 'Subscriptions',
        label_te: 'చందాలు',
        image: 'https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&w=800&q=80',
        icon: '📦',
        order: 999,
        isCustomRoute: true,
        route: '/client/subscriptions',
      });

      data.sort((a, b) => {
        if (a.order !== undefined && b.order !== undefined) return a.order - b.order;
        return (a.label || '').localeCompare(b.label || '');
      });
      setServices(data);
      setLoading(false);
    }, (error) => {
      console.error('Error fetching services:', error);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const decoratedServices = useMemo(() => services.map(svc => {
    if (svc.id === 'subscriptions_virtual') {
      const subscriptionCategory = categories.find(c => c.toLowerCase().includes('subscription'))
        || SUBSCRIPTIONS_CATEGORY;
      return { ...svc, category: subscriptionCategory };
    }
    return { ...svc, category: svc.category || FALLBACK_CATEGORY };
  }), [services, categories]);

  const categoryNames = useMemo(() => {
    const ordered = [];
    const seen = new Set();
    const add = (value) => {
      const name = String(value || '').trim();
      if (!name) return;
      const key = name.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      ordered.push(name);
    };
    categories.forEach(add);
    decoratedServices.forEach(service => add(service.category));
    return ordered;
  }, [categories, decoratedServices]);

  const categoryCounts = useMemo(() => {
    const counts = { All: decoratedServices.length };
    categoryNames.forEach(category => { counts[category] = 0; });
    decoratedServices.forEach(service => {
      counts[service.category] = (counts[service.category] || 0) + 1;
    });
    return counts;
  }, [categoryNames, decoratedServices]);

  const visibleCategories = useMemo(
    () => categoryNames.filter(category => (categoryCounts[category] || 0) > 0),
    [categoryNames, categoryCounts],
  );

  useEffect(() => {
    if (activeCategory !== 'All' && !visibleCategories.includes(activeCategory)) {
      setActiveCategory('All');
    }
  }, [activeCategory, visibleCategories]);

  const searchText = search.trim().toLowerCase();

  const filteredServices = useMemo(() => decoratedServices.filter(service => {
    const matchesCategory = activeCategory === 'All' || service.category === activeCategory;
    if (!matchesCategory) return false;
    if (!searchText) return true;
    return [service.label, service.label_te, service.desc, service.category]
      .some(value => String(value || '').toLowerCase().includes(searchText));
  }), [decoratedServices, activeCategory, searchText]);

  const groupedServices = useMemo(() => categoryNames
    .map(category => ({
      category,
      services: filteredServices.filter(service => service.category === category),
    }))
    .filter(group => group.services.length > 0), [categoryNames, filteredServices]);

  if (loading) {
    return (
      <div className="mx-auto min-h-screen max-w-5xl px-4 py-6 lg:px-8">
        <div className="animate-pulse space-y-6">
          <div className="h-10 w-32 rounded-lg bg-muted" />
          <div className="h-8 w-64 rounded-lg bg-muted" />
          <div className="flex gap-2">
            {[1, 2, 3, 4].map(item => <div key={item} className="h-10 w-28 rounded-xl bg-muted" />)}
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map(item => <div key={item} className="h-64 rounded-2xl bg-muted" />)}
          </div>
        </div>
      </div>
    );
  }

  if (services.length === 0) {
    return (
      <div className="px-4 py-20 text-center">
        <div className="mb-4 text-5xl">⚙️</div>
        <h2 className="mb-2 text-2xl font-bold text-foreground font-sora">Services not configured</h2>
        <p className="mx-auto max-w-md text-sm text-muted-foreground">
          The services list is currently empty. If you are an Admin, please go to the "Manage Services" tab and click "Sync Defaults".<br />
          (Note: Make sure your Firebase Rules are updated as instructed).
        </p>
        <button onClick={() => navigate(-1)} className="mt-6 rounded-xl bg-muted px-6 py-2 font-bold text-foreground transition-colors hover:bg-border">
          Go Back
        </button>
      </div>
    );
  }

  return (
    <div className="relative isolate mx-auto min-h-screen max-w-5xl px-4 py-6 pb-32 lg:px-8">
      <div className="absolute inset-x-0 top-0 -z-10 h-[420px] rounded-b-[60px] bg-gradient-to-b from-primary/5 via-primary/[0.02] to-transparent opacity-70 blur-3xl" />

      <button
        onClick={() => navigate(-1)}
        className="mb-6 inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-muted-foreground shadow-sm transition-colors hover:text-foreground active:scale-95"
      >
        <ArrowLeft strokeWidth={2.5} className="h-4 w-4" />
        Back
      </button>

      <div className="mb-6 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground shadow-subtle">
            <Sparkles strokeWidth={2.5} className="h-3 w-3 text-primary" />
            {decoratedServices.length} services available
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground font-sora md:text-4xl">
            Services
          </h1>
          <p className="mt-2 max-w-2xl text-sm font-medium leading-relaxed text-muted-foreground">
            Choose a service to view details and start a request. Everything is organised by category so you can find the right survey or support service quickly.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search strokeWidth={2.5} className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search services..."
            aria-label="Search services"
            className="w-full rounded-xl border border-border bg-surface py-2.5 pl-10 pr-10 text-sm font-medium text-foreground shadow-sm outline-none transition-all placeholder:text-muted-foreground/70 focus:border-primary/30 focus:ring-2 focus:ring-primary/10"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="Clear search"
            >
              <X strokeWidth={2.5} className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Category filters */}
      <div className="mb-8 flex gap-2 overflow-x-auto pb-3 custom-scrollbar">
        {['All', ...visibleCategories].map(category => {
          const isActive = activeCategory === category;
          const count = categoryCounts[category] || 0;
          return (
            <button
              key={category}
              type="button"
              onClick={() => setActiveCategory(category)}
              aria-pressed={isActive}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold shadow-sm transition-all ${
                isActive
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border bg-surface text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {category}
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                isActive ? 'bg-background/20 text-background' : 'bg-muted text-muted-foreground'
              }`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {filteredServices.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface px-6 py-16 text-center">
          <Search strokeWidth={1.5} className="mx-auto mb-3 h-10 w-10 text-muted-foreground/30" />
          <h2 className="text-lg font-bold text-foreground font-sora">No services found</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Try a different search term or choose another category.
          </p>
          <button
            onClick={() => { setSearch(''); setActiveCategory('All'); }}
            className="mt-5 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Show all services
          </button>
        </div>
      ) : (
        <div className="space-y-10">
          {groupedServices.map((group, groupIndex) => (
            <section key={group.category} aria-labelledby={`service-category-${groupIndex}`}>
              {activeCategory === 'All' && (
                <div className="mb-4 flex items-center gap-3">
                  <h2 id={`service-category-${groupIndex}`} className="text-sm font-bold uppercase tracking-[0.12em] text-muted-foreground">
                    {group.category}
                  </h2>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                    {group.services.length}
                  </span>
                  <div className="h-px flex-1 bg-border" />
                </div>
              )}
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {group.services.map(service => (
                  <ServiceCard
                    key={service.id}
                    service={service}
                    onOpen={() => navigate(
                      service.isCustomRoute ? service.route : `/client/services/${service.id}`
                    )}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
