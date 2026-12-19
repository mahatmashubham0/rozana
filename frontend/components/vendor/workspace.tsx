'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Bell,
  MessagesSquare,
  Wallet,
  Truck,
  Users,
  UserRoundCheck,
  ChartNoAxesCombined,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Layers3,
  Menu,
  PanelLeft,
  ScanQrCode,
  Settings2,
  ShieldCheck,
  Store,
  UserPlus,
  X,
  ArrowUpRight,
  RefreshCw,
  Utensils,
  CalendarRange,
  ClipboardList,
  BookOpen,
  Plus,
} from 'lucide-react';
import { Tiffin } from '@/components/brand';
import { SignOut } from '@/components/workspace-actions';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/forms';
import { send, feedback } from '@/lib/request';
import type { Profile, Workspace } from '@/lib/session';
import { dateLabel, timestamp, vendorApi, type Dashboard } from './types';
import { Dispatch } from './dispatch';
import { BillingPanel } from '../finance';
import { VendorSupport } from '../support';
import { Overview } from './overview';
import { BusinessProfile, Settings } from './forms';
import { Invite } from './invite';
import { PlansPanel } from './plans/plans-panel';
import { MenusPanel } from './menus/menus-panel';
import { SubscriptionsPanel } from './subscriptions/subscriptions-panel';
import { MealRequestsHub } from './subscriptions/requests-hub';
import { planUrl, subUrl } from './subscriptions/types';

import { Customers, Requests, customerUrl } from './customers';
import { MarketplacePanel } from './marketplace';
const sections = {
  marketplace: { label: 'Marketplace', title: 'Marketplace', icon: Store },
  support: {
    label: 'Support',
    title: 'Support & approvals',
    icon: MessagesSquare,
  },
  billing: { label: 'Billing', title: 'Billing & ledger', icon: Wallet },
  deliveries: { label: 'Deliveries', title: 'Daily deliveries', icon: Truck },
  customers: { label: 'Customers', title: 'Customers', icon: Users },
  subscriptions: {
    label: 'Subscriptions',
    title: 'Customer subscriptions',
    icon: CalendarRange,
  },
  plans: {
    label: 'Meal plans',
    title: 'Subscription plans',
    icon: ClipboardList,
  },
  menus: { label: 'Menus', title: 'Menu management', icon: Utensils },
  'meal-requests': {
    label: 'Meal requests',
    title: 'Leave, extra meals & holidays',
    icon: BookOpen,
  },
  requests: {
    label: 'Join requests',
    title: 'Join requests',
    icon: UserRoundCheck,
  },
  overview: {
    label: 'Overview',
    title: 'Vendor dashboard',
    icon: ChartNoAxesCombined,
  },
  profile: {
    label: 'Business profile',
    title: 'Business profile',
    icon: Store,
  },
  invite: { label: 'Invitations', title: 'Invite customers', icon: ScanQrCode },
  settings: {
    label: 'Meal policies',
    title: 'Business settings',
    icon: Settings2,
  },
  notices: { label: 'Notifications', title: 'Notifications', icon: Bell },
};
export type Section = keyof typeof sections;
function Inbox({ data }: { data: Dashboard }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');
  async function read() {
    setBusy(true);
    setError('');
    try {
      await send(vendorApi(data) + 'notifications/read', {}, 'PATCH');
      startTransition(() => router.refresh());
    } catch (e) {
      setError(feedback(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="v-card max-w-3xl">
      <div className="v-row">
        <h2>{data.unread} unread</h2>
        <button
          className="v-link"
          disabled={!data.unread || busy || pending}
          onClick={read}
        >
          <CheckCheck size={16} /> {busy ? 'Updating…' : 'Mark all read'}
        </button>
      </div>
      <Notice error={error} />
      {!data.notifications.length && (
        <div className="v-empty">
          <Bell />
          <strong>You’re all caught up</strong>New connection requests will
          appear here.
        </div>
      )}
      {data.notifications.map((n) => (
        <article className="v-entry" key={n.id}>
          <span className={'v-dot ' + (n.readAt ? 'muted' : '')} />
          <div className="grow">
            <strong>{n.title}</strong>
            <p>{n.message}</p>
          </div>
          <small>{timestamp(n.createdAt, data.tenant.timezone)}</small>
        </article>
      ))}
    </section>
  );
}

export function VendorWorkspace({
  data,
  profile,
  vendors,
  brand,
}: {
  data: Dashboard;
  profile: Profile;
  vendors: Workspace[];
  brand: string;
}) {
  const query = useSearchParams();
  const view = query.get('view');
  const id = query.get('customer'),
    subId = query.get('subscription'),
    planId = query.get('plan'),
    mode = query.get('mode');
  const editing = !!(id || subId || planId || mode);
  const section: Section =
    view && Object.hasOwn(sections, view) ? (view as Section) : 'overview';
  const [compact, setCompact] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { tenant, unread } = data;
  const [billingError, billingFail] = useState('');
  useEffect(() => {
    if (!data.policy.autoBilling) return;
    send('vendors/' + tenant.id + '/billing/run')
      .then((r) => {
        if (r.count) router.refresh();
      })
      .catch((e) => billingFail(feedback(e)));
  }, [tenant.id, data.policy.autoBilling, data.today, router]);
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawer(false);
        setMenu(false);
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  function go(key: Section) {
    setMenu(false);
    setDrawer(false);
    startTransition(() => {
      if (key === section && !editing) router.refresh();
      else
        router.push(
          '/vendor?tenant=' +
            tenant.id +
            (key === 'overview' ? '' : '&view=' + key),
        );
    });
    window.scrollTo(0, 0);
  }
  const initials = profile.user.name
    .trim()
    .split(/\s+/)
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const nav = (key: Section) => {
    const { label, title, icon: Icon } = sections[key];
    return (
      <button
        key={key}
        className="v-nav"
        aria-label={key === 'subscriptions' ? title : undefined}
        aria-current={section === key ? 'page' : undefined}
        title={label}
        onClick={() => go(key)}
      >
        <Icon />
        <span>{label}</span>
        {key === 'requests' && data.requests.joins > 0 && (
          <b>{data.requests.joins}</b>
        )}
        {key === 'meal-requests' &&
          data.requests.leave + data.requests.quantity > 0 && (
            <b>{data.requests.leave + data.requests.quantity}</b>
          )}
        {key === 'notices' && unread > 0 && <b>{unread}</b>}
      </button>
    );
  };
  return (
    <div
      className={
        'vendor-ui ' + (compact ? 'compact ' : '') + (drawer ? 'opened' : '')
      }
    >
      {drawer && (
        <button
          className="v-shade"
          aria-label="Dismiss menu"
          onClick={() => setDrawer(false)}
        />
      )}
      <aside className="v-side">
        <div className="v-brand">
          <span>
            <Layers3 size={23} />
          </span>
          <strong>{brand}</strong>
          <button
            className="v-mobile ml-auto"
            aria-label="Close navigation"
            onClick={() => setDrawer(false)}
          >
            <X />
          </button>
        </div>
        <nav aria-label="Vendor navigation">
          <small>Workspace</small>
          {nav('overview')}
          {nav('customers')}
          {nav('subscriptions')}
          {nav('deliveries')}
          {nav('billing')}
          {nav('support')}
          {nav('plans')}
          {nav('menus')}
          {nav('meal-requests')}
          {nav('requests')}
          {nav('marketplace')}
          {nav('notices')}
          <small>Business</small>
          {nav('profile')}
          {nav('invite')}
          {nav('settings')}
          <small>Account</small>
          <Link prefetch={false} href="/sessions" className="v-nav" title="Sessions">
            <ShieldCheck />
            <span>Sessions</span>
          </Link>
        </nav>
        <div className="v-side-bottom">
          <div className="v-promo">
            <Tiffin />
            <strong>Grow your kitchen</strong>
            <p>Share your vendor code to connect with customers.</p>
            <button onClick={() => go('invite')}>
              Share invitation <ArrowUpRight size={16} />
            </button>
          </div>
          <button
            className="v-business"
            onClick={() => go('profile')}
            title={tenant.businessName}
          >
            <span className="v-icon">
              {tenant.logo ? (
                <img src={tenant.logo} alt="" />
              ) : (
                <Store size={19} />
              )}
            </span>
            <span className="truncate">
              {tenant.businessName}
              <small>Tiffin service</small>
            </span>
          </button>
        </div>
      </aside>
      <div className="v-body">
        <header className="v-bar">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className="v-icon-button v-desktop"
              aria-label="Toggle sidebar"
              aria-expanded={!compact}
              onClick={() => setCompact(!compact)}
            >
              <PanelLeft />
            </button>
            <button
              className="v-icon-button v-mobile"
              aria-label="Open navigation"
              onClick={() => setDrawer(true)}
            >
              <Menu />
            </button>
            <div className="v-crumb">
              <span className="truncate">{tenant.businessName}</span>
              <ChevronRight size={14} />
              <b>{sections[section].label}</b>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <button
              aria-label="Refresh workspace"
              className="v-icon-button"
              disabled={pending}
              onClick={() => startTransition(() => router.refresh())}
            >
              <RefreshCw className={pending ? 'animate-spin' : ''} />
            </button>
            <button
              className="v-icon-button relative"
              aria-label={'Open notifications, ' + unread + ' unread'}
              onClick={() => go('notices')}
            >
              <Bell />
              {unread > 0 && <i />}
            </button>
            <div className="v-account" ref={menuRef}>
              <button
                aria-label="Account menu"
                aria-expanded={menu}
                onClick={() => setMenu(!menu)}
              >
                <span className="v-avatar">{initials}</span>
                <span className="v-desktop truncate">
                  {profile.user.name}
                  <small>{data.role === 'OWNER' ? 'Owner' : 'Manager'}</small>
                </span>
                <ChevronDown size={15} />
              </button>
              {menu && (
                <div className="v-popover">
                  <div className="break-all">{profile.user.email}</div>
                  <button onClick={() => go('profile')}>
                    Business profile
                  </button>
                  {vendors.length > 1 && (
                    <>
                      <small>Switch business</small>
                      {vendors.map((v) => (
                        <Link prefetch={false} key={v.id} href={'/vendor?tenant=' + v.id}>
                          {v.name}
                        </Link>
                      ))}
                    </>
                  )}
                  {profile.user.customerReadyAt && (
                    <Link prefetch={false} href="/customer">Customer dashboard</Link>
                  )}
                  <Link prefetch={false} href="/sessions">Manage sessions</Link>
                  <SignOut />
                </div>
              )}
            </div>
          </div>
        </header>
        <main>
          <div className="v-page-header">
            <div>
              <h1>
                {section === 'customers' && editing
                  ? mode === 'new'
                    ? 'Add customer'
                    : mode === 'edit'
                      ? 'Edit customer'
                      : 'Customer profile'
                  : sections[section].title}
              </h1>
              <p>
                {section === 'overview'
                  ? dateLabel(data.today, true)
                  : tenant.businessName + ' · Tiffin service'}
              </p>
            </div>
            {section === 'customers' && !editing && (
              <Button asChild className="v-cta">
                <Link prefetch={false} href={customerUrl(data, undefined, 'new')}>
                  <UserPlus size={17} />
                  <span>Add customer</span>
                </Link>
              </Button>
            )}
            {section === 'plans' && !editing && (
              <Button asChild className="v-cta">
                <Link prefetch={false} href={planUrl(data, undefined, 'new')}>
                  <Plus size={17} />
                  <span>New plan</span>
                </Link>
              </Button>
            )}
            {section === 'subscriptions' && !editing && (
              <Button asChild className="v-cta">
                <Link prefetch={false} href={subUrl(data, undefined, 'new')}>
                  <Plus size={17} />
                  <span>Assign subscription</span>
                </Link>
              </Button>
            )}
            {section === 'overview' && (
              <Button className="v-cta" onClick={() => go('invite')}>
                <UserPlus size={17} />
                <span>Invite customer</span>
              </Button>
            )}
          </div>
          {section === 'overview' && <Overview data={data} go={go} />}
          {section === 'customers' && <Customers data={data} />}
          {section === 'subscriptions' && <SubscriptionsPanel data={data} />}
          {section === 'deliveries' && (
            <Dispatch data={data} actor={profile.user.id} />
          )}
          {billingError && (
            <p role="alert">Automatic billing · {billingError}</p>
          )}{' '}
          {section === 'billing' && <BillingPanel data={data} />}
          {section === 'support' && <VendorSupport data={data} />}
          {section === 'plans' && <PlansPanel data={data} />}
          {section === 'menus' && <MenusPanel data={data} />}
          {section === 'meal-requests' && <MealRequestsHub data={data} />}
          {section === 'marketplace' && <MarketplacePanel data={data} />}
          {section === 'requests' && <Requests data={data} />}
          {section === 'profile' && <BusinessProfile data={data} />}
          {section === 'settings' && <Settings data={data} />}
          {section === 'notices' && <Inbox data={data} />}
          {section === 'invite' && <Invite data={data} />}
        </main>
      </div>
    </div>
  );
}
