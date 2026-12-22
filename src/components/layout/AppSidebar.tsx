import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  useSidebar,
} from "@/components/ui/sidebar"
import Image from "next/image"
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { toast } from 'sonner'

const MAIN_NAV_ITEMS = [
  { icon: '📊', label: 'Dashboard', href: '/admin' },
  { icon: '🙋', label: 'Volunteers', href: '/admin/volunteers' },
  { icon: '🗳️', label: 'Party Agents', href: '/admin/agents' },
  { icon: '🏛️', label: 'Support Groups', href: '/admin/support-groups' },
  { icon: '💰', label: 'Donations', href: '/admin/donations' },
  { icon: '💬', label: 'Feedback', href: '/admin/feedback' },
  { icon: '🎙️', label: 'MAI Listens', href: '/admin/mai-listens' },
  { icon: '🌍', label: 'Diaspora', href: '/admin/diaspora' },
  { icon: '🧑‍🎓', label: 'Youth Council', href: '/admin/youth-council' },
  { icon: '👩‍💼', label: 'Women Network', href: '/admin/women-network' },
  { icon: '❓', label: 'Ask MAI', href: '/admin/ask-mai' },
  { icon: '✨', label: 'MAI Impact', href: '/admin/mai-impact' },
  { icon: '📰', label: 'News', href: '/admin/news' },
  { icon: '📅', label: 'Events', href: '/admin/events' },
  { icon: '📸', label: 'Media Gallery', href: '/admin/media' },
]

const GENERAL_NAV_ITEMS = [
  { icon: '📢', label: 'Broadcast', href: '/admin/broadcast' },
  { icon: '🎥', label: 'Testimonials', href: '/admin/testimonials' },
  { icon: '📄', label: 'Manifesto', href: '/admin/manifesto' },
]

const ACADEMY_NAV_ITEMS = [
  { icon: '🎓', label: 'School Dashboard', href: '/admin/academy' },
  { icon: '👤', label: 'Students', href: '/admin/academy/users' },
  { icon: '📅', label: 'Schedule', href: '/admin/academy/schedule' },
  { icon: '📚', label: 'Courses', href: '/admin/academy/courses' },
  { icon: '📋', label: 'Tasks', href: '/admin/academy/tasks' },
  { icon: '🏆', label: 'Capstones', href: '/admin/academy/capstones' },
  { icon: '👥', label: 'My Group', href: '/admin/academy/groups' },
  { icon: '🔔', label: 'Notifications', href: '/admin/academy/notifications' },
]

export function AppSidebar() {
  const { setOpenMobile } = useSidebar()
  const pathname = usePathname()
  const router = useRouter()

  async function handleLogout() {
    await fetch('/api/admin/logout', { method: 'POST' })
    toast.success('Logged out')
    router.push('/admin/login')
  }

  const handleNavClick = () => setOpenMobile(false)

  const renderNavLink = (item: { icon: string; label: string; href: string }) => {
    const active =
      item.href === '/admin' || item.href === '/admin/academy'
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(`${item.href}/`)
    return (
      <Link
        key={item.href}
        href={item.href}
        className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-colors ${
          active ? 'bg-[#f97316] text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'
        }`}
        onClick={handleNavClick}
      >
        <span className="text-base">{item.icon}</span>
        {item.label}
      </Link>
    )
  }

  return (
    <Sidebar>
      <SidebarHeader className="bg-[#01381d]">
        <div className="px-6 pt-6 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Image src="/image_4.png" alt="MAI Logo" width={40} height={40} className="h-10 w-auto" />
            <div>
              <p className="text-white font-black text-base leading-none">MAI</p>
              <p className="text-white/50 text-[0.65rem] tracking-widest uppercase">Admin Portal</p>
            </div>
          </div>
        </div>
      </SidebarHeader>
      
      <SidebarContent className="bg-[#01381d]">
        <nav className="px-3 py-6 space-y-1">
          {MAIN_NAV_ITEMS.map(renderNavLink)}
          
          <div className="px-3 py-2 mt-4">
            <div className="text-[9px] font-bold text-ink-muted uppercase tracking-wider px-2 py-1.5">
              General
            </div>
            {GENERAL_NAV_ITEMS.map(renderNavLink)}
          </div>

          <div className="px-3 py-2 mt-4">
            <div className="text-[9px] font-bold text-ink-muted uppercase tracking-wider px-2 py-1.5">
              Academy
            </div>
            {ACADEMY_NAV_ITEMS.map(renderNavLink)}
          </div>
        </nav>
      </SidebarContent>

      <SidebarFooter className="border-t border-white/10 bg-[#01381d]">
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-white/70 hover:bg-white/10 hover:text-white transition-colors w-full"
        >
          <span className="text-base">🚪</span>
          Logout
        </button>
      </SidebarFooter>
    </Sidebar>
  )
}