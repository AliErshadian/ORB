import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'

interface OrbContextMenuProps {
  x: number
  y: number
  alwaysOnTop: boolean
  version: string
  onHide: () => void
  onResetPosition: () => void
  onToggleAlwaysOnTop: () => void
  onOpenHistory?: () => void
  onOpenSettings?: () => void
  onOpenAbout?: () => void
  onQuit: () => void
  onClose: () => void
}

export function OrbContextMenu({
  x,
  y,
  alwaysOnTop,
  version,
  onHide,
  onResetPosition,
  onToggleAlwaysOnTop,
  onOpenHistory,
  onOpenSettings,
  onOpenAbout,
  onQuit,
  onClose
}: OrbContextMenuProps): JSX.Element {
  const { t } = useTranslation()

  return (
    <motion.div
      className="no-drag absolute z-50 min-w-[180px] overflow-hidden rounded-xl border border-white/10 bg-slate-900/90 shadow-orb-glow backdrop-blur-xl light-panel"
      style={{ left: Math.min(x, 40), top: Math.min(y, 40) }}
      initial={{ opacity: 0, scale: 0.92, y: -4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94, y: -2 }}
      transition={{ duration: 0.16 }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      {onOpenSettings && <MenuItem label={t('menu.settings')} onClick={onOpenSettings} />}
      {onOpenHistory && <MenuItem label={t('menu.history')} onClick={onOpenHistory} />}
      {onOpenAbout && <MenuItem label={t('menu.about')} onClick={onOpenAbout} />}
      <div className="my-1 h-px bg-white/10" />
      <MenuItem label={t('menu.hide')} onClick={onHide} />
      <MenuItem label={t('menu.resetPosition')} onClick={onResetPosition} />
      <MenuItem
        label={
          alwaysOnTop ? t('menu.disableAlwaysOnTop') : t('menu.enableAlwaysOnTop')
        }
        onClick={onToggleAlwaysOnTop}
      />
      <div className="my-1 h-px bg-white/10" />
      <div className="px-3 py-1.5 text-[10px] uppercase tracking-wider text-slate-500">
        ORB v{version}
      </div>
      <MenuItem label={t('menu.quit')} danger onClick={onQuit} />
    </motion.div>
  )
}

function MenuItem({
  label,
  onClick,
  danger
}: {
  label: string
  onClick: () => void
  danger?: boolean
}): JSX.Element {
  return (
    <button
      type="button"
      className={`no-drag w-full px-3 py-2 text-start text-sm transition-colors hover:bg-white/10 ${
        danger ? 'text-rose-300 hover:text-rose-200' : 'text-slate-100'
      }`}
      onClick={onClick}
    >
      {label}
    </button>
  )
}
