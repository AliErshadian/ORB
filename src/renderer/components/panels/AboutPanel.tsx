import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'

interface AboutPanelProps {
  version: string
  onClose: () => void
}

export function AboutPanel({ version, onClose }: AboutPanelProps): JSX.Element {
  const { t } = useTranslation()

  return (
    <motion.div
      className="no-drag absolute inset-x-2 top-2 z-30 max-h-[95%] overflow-auto rounded-2xl border border-white/10 bg-slate-950/92 p-4 shadow-orb-glow backdrop-blur-xl"
      initial={{ opacity: 0, y: 10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8 }}
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-violet-300/70">
            {t('about.title')}
          </div>
          <div className="mt-1 bg-gradient-to-r from-cyan-300 to-violet-300 bg-clip-text text-xl font-semibold text-transparent">
            {t('app.name')}
          </div>
          <div className="text-[11px] text-slate-400">{t('about.version', { version })}</div>
        </div>
        <button
          type="button"
          className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/5"
          onClick={onClose}
        >
          {t('about.close')}
        </button>
      </div>

      <p className="mb-3 text-xs leading-relaxed text-slate-300">
        {t('about.description')}
      </p>
      <p className="mb-3 rounded-xl border border-emerald-400/20 bg-emerald-500/10 px-3 py-2 text-[11px] leading-relaxed text-emerald-100">
        {t('about.privacy')}
      </p>
      <p className="mb-4 text-[11px] leading-relaxed text-slate-400">{t('about.stack')}</p>
      <div className="text-[10px] uppercase tracking-wider text-slate-500">
        {t('about.license')}
      </div>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{t('about.copyright')}</p>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{t('about.thirdParty')}</p>
    </motion.div>
  )
}
