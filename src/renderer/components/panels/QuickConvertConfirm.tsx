import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { FormatId } from '@shared/formats'
import type { QuickConvertProfile } from '@shared/quickConvert'

interface QuickConvertConfirmProps {
  fileName: string
  sourceFormat: FormatId
  profile: QuickConvertProfile
  onConfirm: () => void
  onChooseFormat: () => void
  onCancel: () => void
}

export function QuickConvertConfirm({
  fileName,
  sourceFormat,
  profile,
  onConfirm,
  onChooseFormat,
  onCancel
}: QuickConvertConfirmProps): JSX.Element {
  const { t, i18n } = useTranslation()

  return (
    <motion.div
      className="no-drag absolute inset-x-3 bottom-3 z-40 rounded-2xl border border-violet-400/20 bg-slate-950/90 p-3 text-slate-100 shadow-2xl backdrop-blur-xl"
      data-no-move
      dir={i18n.dir()}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      role="dialog"
      aria-label={t('quickActions.confirmTitle')}
    >
      <h2 className="text-sm font-semibold">{t('quickActions.confirmTitle')}</h2>
      <p className="mt-1 text-[11px] text-slate-300">
        {t('quickActions.confirmBody', {
          file: fileName,
          from: sourceFormat.toUpperCase(),
          to: profile.outputFormat.toUpperCase()
        })}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded-lg bg-gradient-to-r from-violet-500 to-cyan-500 px-3 py-1.5 text-[11px] font-semibold text-white"
          onClick={onConfirm}
        >
          {t('quickActions.confirmRun')}
        </button>
        <button
          type="button"
          className="rounded-lg border border-white/15 px-3 py-1.5 text-[11px] text-slate-200"
          onClick={onChooseFormat}
        >
          {t('quickActions.chooseFormat')}
        </button>
        <button
          type="button"
          className="rounded-lg px-3 py-1.5 text-[11px] text-slate-400 hover:text-slate-200"
          onClick={onCancel}
        >
          {t('quickActions.close')}
        </button>
      </div>
    </motion.div>
  )
}
