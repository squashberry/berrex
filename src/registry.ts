import type { ComponentType } from 'react';
import type { IconName } from './lib/icons';
import { Home } from './pages/Home';
import { Markets } from './pages/Markets';
import { Wallet } from './pages/Wallet';
import { Profile } from './pages/Profile';
import { Asset } from './pages/Asset';
import { TradePlan } from './pages/TradePlan';
import { News, Calendar, Learn, Lesson, ToolsHub, RiskCalc, Heatmap, AlertsPage, Compare } from './pages/Discover';
import { Plans, SubscribeSheet, CurrencySheet } from './pages/Plans';
import { InstallDialog, NotifyDialog } from './ui/NagPopups';
import { AuthPage, VerifySheet, ForgotSheet, AuthGateDialog } from './pages/Auth';
import { ChartPage, IndicatorsSheet, ChartSettingsSheet } from './pages/ChartPage';
import { Analyse, AnalysePicker, AiInfoSheet, AiLimitDialog } from './pages/Analyse';
import { DemoHome, DemoMarkets, DemoPositions, DemoHistory, DemoAsset, Achievements } from './pages/Demo';
import { SearchSheet, NotificationsSheet, AlertSheet, ConverterSheet, HoldingSheet, EditProfileSheet, NewsSheet, ReviewSheet, SuccessDialog, TipDialog, ConfirmDialog, ThemeSheet, RiskNoticeSheet, SortSheet, AvatarSheet } from './sheets/Sheets';
import { DPicker, DOrder, DManage, DTopUp, DLeverage, DTrade, DBadge, DAccount } from './sheets/DemoSheets';

type PageC = ComponentType<{ params: any }>;
export const PAGES: Record<string, PageC> = {
  home: Home, markets: Markets, wallet: Wallet, profile: Profile,
  asset: Asset, trade: TradePlan, news: News, calendar: Calendar, learn: Learn, lesson: Lesson, tools: ToolsHub, risk: RiskCalc, heatmap: Heatmap, alerts: AlertsPage, compare: Compare, analyse: Analyse, chart: ChartPage, plans: Plans, auth: AuthPage as any,
  dhome: DemoHome, dmarkets: DemoMarkets, dpositions: DemoPositions, dhistory: DemoHistory, dasset: DemoAsset, badges: Achievements,
};

type SheetC = ComponentType<{ params: any; close: () => void }>;
export const SHEETS: Record<string, { C: SheetC; kind?: 'sheet' | 'dialog' | 'full' }> = {
  search: { C: SearchSheet, kind: 'full' },
  notifications: { C: NotificationsSheet, kind: 'full' },
  alert: { C: AlertSheet },
  converter: { C: ConverterSheet },
  holding: { C: HoldingSheet },
  editProfile: { C: EditProfileSheet },
  avatar: { C: AvatarSheet },
  news: { C: NewsSheet, kind: 'full' },
  review: { C: ReviewSheet },
  success: { C: SuccessDialog, kind: 'dialog' },
  ailimit: { C: AiLimitDialog as any, kind: 'dialog' },
  authgate: { C: AuthGateDialog as any, kind: 'dialog' },
  installapp: { C: InstallDialog as any, kind: 'dialog' },
  notifyme: { C: NotifyDialog as any, kind: 'dialog' },
  verify: { C: VerifySheet as any },
  forgot: { C: ForgotSheet as any },
  tip: { C: TipDialog, kind: 'dialog' },
  confirm: { C: ConfirmDialog, kind: 'dialog' },
  theme: { C: ThemeSheet },
  riskNotice: { C: RiskNoticeSheet },
  sort: { C: SortSheet },
  dpicker: { C: DPicker, kind: 'full' },
  dorder: { C: DOrder, kind: 'full' },
  dmanage: { C: DManage },
  dtopup: { C: DTopUp },
  dleverage: { C: DLeverage },
  dtrade: { C: DTrade },
  dbadge: { C: DBadge, kind: 'dialog' },
  daccount: { C: DAccount },
  apicker: { C: AnalysePicker, kind: 'full' },
  aiinfo: { C: AiInfoSheet },
  indicators: { C: IndicatorsSheet },
  chartset: { C: ChartSettingsSheet },
  subscribe: { C: SubscribeSheet, kind: 'full' },
  currency: { C: CurrencySheet, kind: 'full' },
};

export const TABS: Record<'main' | 'demo', { id: string; label: string; icon: IconName; fill?: boolean }[]> = {
  main: [
    { id: 'home', label: 'Home', icon: 'home', fill: true },
    { id: 'markets', label: 'Markets', icon: 'markets' },
    { id: 'wallet', label: 'Wallet', icon: 'wallet' },
    { id: 'profile', label: 'Profile', icon: 'user' },
  ],
  demo: [
    { id: 'dhome', label: 'Home', icon: 'home', fill: true },
    { id: 'dmarkets', label: 'Markets', icon: 'markets' },
    { id: 'dpositions', label: 'Positions', icon: 'layers' },
    { id: 'dhistory', label: 'History', icon: 'history' },
  ],
};
