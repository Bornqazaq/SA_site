import {
  Award, BarChart3, Crown, Volume2, VolumeX, Book, Box, Braces, Calendar, Check, ChevronLeft, ChevronRight, Clock, Code, Container, Cpu, Database, Download, Eye, EyeOff,
  Flame, FunctionSquare, Gamepad2, Globe, Key, Languages, Layers, LayoutTemplate, Link, List, Lock, LogOut, Menu, Move, NotebookPen,
  Palette, Pencil, Plus, Puzzle, Rocket, Route, Server, Settings, Shield, Sigma, Smartphone, Sparkles, Swords, Target, Terminal, Trash2,
  Trophy, Upload, User, Workflow, X, Zap, Activity, type LucideIcon
} from 'lucide-react';

// Icon names used in the data (topic.icon, tree.icon) and in the UI, mapped to Lucide icons.
const ICONS: Record<string, LucideIcon> = {
  activity: Activity, award: Award, book: Book, crown: Crown, volume: Volume2, 'volume-off': VolumeX, box: Box, braces: Braces, calendar: Calendar, chart: BarChart3, check: Check,
  'chevron-left': ChevronLeft, 'chevron-right': ChevronRight, clock: Clock, code: Code, container: Container, cpu: Cpu, database: Database,
  download: Download, eye: Eye, 'eye-off': EyeOff, edit: Pencil, flame: Flame, function: FunctionSquare, game: Gamepad2, globe: Globe, key: Key, languages: Languages,
  layers: Layers, layout: LayoutTemplate, link: Link, list: List, lock: Lock, logout: LogOut, menu: Menu, move: Move, notes: NotebookPen,
  palette: Palette, phone: Smartphone, plus: Plus, puzzle: Puzzle, rocket: Rocket, route: Route, server: Server, settings: Settings,
  shield: Shield, sigma: Sigma, spark: Sparkles, swords: Swords, target: Target, terminal: Terminal, trash: Trash2, tree: Workflow,
  trophy: Trophy, upload: Upload, user: User, x: X, zap: Zap
};

export function Icon({ name, size = 18, className }: { name: string; size?: number; className?: string }) {
  const Component = ICONS[name] || Code;
  return <Component size={size} className={className} aria-hidden="true" />;
}
