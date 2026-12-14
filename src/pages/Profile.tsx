import type { ReactNode } from 'react';
import { AiOrb } from './Analyse';
import { PlanChip } from './Plans';
import { PLANS, currentPlan } from '../engine/plans';
import { Avatar } from '../ui/shared';
import { Toggle } from '../ui/kit';
import { Icon, type IconName } from '../lib/icons';
import { useSettings, settings } from '../store/settings';
import { level, useDemo, badges } from '../store/demo';
import { nav } from '../store/nav';

function Row({ icon, title, sub, right, onClick }: { icon: IconName; title: string; sub?: string; right?: ReactNode; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className="set-row" onClick={onClick}>
      <span className="set-ico"><Icon name={icon} size={20} /></span>
      <span className="set-text"><b>{title}</b>{sub && <small>{sub}</small>}</span>
      {right ?? (onClick && <Icon name="chevR" size={18} />)}
    </Tag>
  );
}

export function Profile() {
  const s = useSettings();
  const d = useDemo();
  const lv = level(d.xp);
  const done = badges(d).filter(b => b.done).length;
  const joined = s.profile ? new Date(s.profile.joined).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '';
  const activePlan = currentPlan();
  return (
    <div className="page-scroll">
      <div className="page-title top"><h1>Profile</h1><small>Your workspace on this device</small></div>
      <section className="card profile-card">
        <Avatar size={64} onClick={() => nav.sheet('editProfile')} />
        <div><b>{s.profile?.name ?? 'Guest'} <PlanChip /></b><small>{s.profile?.email || 'Guest profile'}</small><small>Member since {joined}</small></div>
        <button className="circle-btn y" onClick={() => nav.sheet('editProfile')} aria-label="Edit profile"><Icon name="edit" size={18} /></button>
      </section>

      <section className="stat-strip">
        <div><b>{s.watch.length}</b><small>Watching</small></div>
        <div><b>{s.alerts.filter(a => !a.firedAt).length}</b><small>Alerts</small></div>
        <div><b>{s.lessons.length}</b><small>Lessons</small></div>
        <div><b>{done}</b><small>Badges</small></div>
      </section>

      <button className="card pro-card" onClick={() => nav.push('plans')}>
        <AiOrb size={52} />
        <span><b>{activePlan !== 'free' ? `BerreX ${PLANS[activePlan].name}` : 'Go Pro'}</b><small>{activePlan !== 'free' ? (s.sub?.expiresAt ? `Active until ${new Date(s.sub.expiresAt).toLocaleDateString()}` : 'Manage your plan') : 'No ads, deeper analysis, signal alerts'}</small></span>
        <span className="ai-go"><Icon name="chevR" size={18} sw={2.8} /></span>
        <i className="shine" />
      </button>

      <button className="card demo-card" onClick={() => nav.switchMode('demo')}>
        <span className="dc-ico"><Icon name="rocket" size={24} /></span>
        <span><b>Demo Arena · Level {lv.lv}</b><small>{lv.next} XP to next level</small><i className="xp"><em style={{ width: `${lv.pct}%` }} /></i></span>
        <Icon name="chevR" size={20} sw={2.6} />
      </button>

      <h3 className="group-title">Appearance</h3>
      <div className="card group">
        <Row icon="moon" title="Theme" sub={s.theme === 'auto' ? 'Match system' : s.theme === 'dark' ? 'Dark' : 'Light'} onClick={() => nav.sheet('theme')} />
        <Row icon="eyeOff" title="Hide balances" sub="Mask amounts across the app" right={<Toggle on={s.hideBalance} onChange={v => settings.set({ hideBalance: v })} label="Hide balances" />} />
        <Row icon="bolt" title="Haptics" sub="Subtle vibration on taps" right={<Toggle on={s.haptics} onChange={v => settings.set({ haptics: v })} label="Haptics" />} />
      </div>

      <h3 className="group-title">Tools</h3>
      <div className="card group">
        <Row icon="bell" title="Price alerts" sub={`${s.alerts.filter(a => !a.firedAt).length} active`} onClick={() => nav.push('alerts')} />
        <Row icon="calc" title="Risk calculator" sub="Position size & pip value" onClick={() => nav.push('risk')} />
        <Row icon="swap" title="Currency converter" onClick={() => nav.sheet('converter')} />
        <Row icon="calendar" title="Economic calendar" onClick={() => nav.push('calendar')} />
        <Row icon="book" title="Learn forex" sub={`${s.lessons.length} of 6 lessons done`} onClick={() => nav.push('learn')} />
        <Row icon="trophy" title="Achievements" sub={`${done} of 8 unlocked`} onClick={() => { nav.switchMode('demo'); window.setTimeout(() => nav.push('badges'), 1350); }} />
      </div>

      <h3 className="group-title">Preferences</h3>
      <div className="card group">
        <Row icon="sparkle" title="Tips & suggestions" sub="Occasional helpful pop-ups" right={<Toggle on={s.tips} onChange={v => settings.set({ tips: v })} label="Tips" />} />
        <Row icon="ext" title="Join Exness" sub="Open an account with my invite link" onClick={() => window.open('https://one.exnessonelink.com/a/dddgtj4ils?source=app', '_blank', 'noopener,noreferrer')} />
      </div>

      <h3 className="group-title">About</h3>
      <div className="card group">
        <Row icon="shield" title="Risk notice" sub="Please read before trading" onClick={() => nav.sheet('riskNotice')} />
        <Row icon="info" title="BerreX 2.0" sub="Simulated prices · built for learning" />
        <Row icon="trash" title="Reset demo account" sub="Back to $10,000" onClick={() => nav.sheet('confirm', { title: 'Reset the demo account?', text: 'Positions, orders and history will be cleared and your balance returns to $10,000.', ok: 'Reset', danger: true, action: 'resetDemo' })} />
        <Row icon="logout" title="Sign out" sub={s.profile?.email || 'Back to guest mode'} onClick={() => nav.sheet('confirm', { title: 'Sign out?', text: 'You will go back to guest mode and can only view Home and charts until you sign in again.', ok: 'Sign out', danger: true, action: 'signout' })} />
        <Row icon="logout" title="Erase all data" sub="Profile, watchlist, wallet and demo" onClick={() => nav.sheet('confirm', { title: 'Erase everything?', text: 'This clears all BerreX data stored on this device and restarts the app.', ok: 'Erase & restart', danger: true, action: 'erase' })} />
      </div>
      <p className="fine">BerreX is an educational app. Quotes are simulated and orders are never sent to a broker.</p>
    </div>
  );
}
