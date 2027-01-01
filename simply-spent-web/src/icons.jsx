import { Utensils, Car, ShoppingBag, Film, HeartPulse, Zap, House, Shield, GraduationCap, Plane, Repeat, Briefcase, Laptop, TrendingUp, Building2, Gift, RotateCcw, Award, Ellipsis, Tag, ArrowLeftRight, Landmark, Banknote, CreditCard, Wallet } from 'lucide-react'

const CATEGORY = {
  'Food & Dining': Utensils, Transportation: Car, Shopping: ShoppingBag, Entertainment: Film, Healthcare: HeartPulse,
  Utilities: Zap, 'Rent/Mortgage': House, Insurance: Shield, Education: GraduationCap, Travel: Plane, Subscriptions: Repeat,
  Salary: Briefcase, Freelance: Laptop, Investment: TrendingUp, Business: Building2, Gift, Refund: RotateCcw, Bonus: Award, Other: Ellipsis,
}
const BOOK = { bank: Landmark, cash: Banknote, card: CreditCard, wallet: Wallet }

export function CategoryIcon({ name, transfer, size = 18 }) {
  const Icon = transfer ? ArrowLeftRight : CATEGORY[name] || Tag
  return <Icon size={size} strokeWidth={1.75} aria-hidden="true" />
}

export function BookIcon({ type, size = 16 }) {
  const Icon = BOOK[type] || Wallet
  return <Icon size={size} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
}
