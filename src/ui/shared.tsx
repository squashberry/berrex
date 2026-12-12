import { Icon } from '../lib/icons';
import { LogoMark } from './Logo';
import { nav } from '../store/nav';
import { useSettings, AVATARS } from '../store/settings';

export function Avatar({ size = 40, onClick }: { size?: number; onClick?: () => void }) {
  const { profile } = useSettings();
  const c = AVATARS[profile?.avatar ?? 0];
  return (
    <button className="avatar" style={{ width: size, height: size, background: c, color: c === '#FFDD2A' ? '#111' : '#fff', fontSize: size * 0.4 }} onClick={onClick} aria-label="Profile">
      {(profile?.name?.[0] ?? 'B').toUpperCase()}
    </button>
  );
}

export function TopBar({ demo = false }: { demo?: boolean }) {
  const { notifs } = useSettings();
  const unread = notifs.filter(n => !n.read).length;
  return (
    <header className={demo ? 'topbar demo' : 'topbar'}>
      <button className="topbar-logo" onClick={() => nav.tab(demo ? 'dhome' : 'home')} aria-label="BerreX home"><LogoMark size={40} /></button>
      <div className="topbar-right">
        {demo && <button className="pill-btn dark" onClick={() => nav.switchMode('main')}><Icon name="logout" size={15} sw={2.4} /> Exit</button>}
        <button className="topbar-search" onClick={() => nav.sheet('search')}><Icon name="search" size={18} sw={2.2} /><span>Search markets, news and tools</span><kbd>/</kbd></button>
        <button className="circle-btn topbar-search-icon" onClick={() => nav.sheet('search')} aria-label="Search"><Icon name="search" size={20} /></button>
        <button className="circle-btn" onClick={() => nav.sheet('notifications')} aria-label="Notifications"><Icon name="bell" size={20} />{unread > 0 && <i className="badge">{unread > 9 ? '9+' : unread}</i>}</button>
      </div>
    </header>
  );
}
