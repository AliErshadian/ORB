import { useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { AppSettings, AnimationIntensity, LanguageCode, ThemeMode } from '@shared/types'

interface SettingsPanelProps {
  settings: AppSettings
  onChange: (settings: AppSettings) => void
  onClose: () => void
}

export function SettingsPanel({
  settings,
  onChange,
  onClose
}: SettingsPanelProps): JSX.Element {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)

  const patch = async (partial: Partial<AppSettings>): Promise<void> => {
    setBusy(true)
    try {
      const result = await window.orb.settings.set(partial)
      if (result.ok) onChange(result.data)
    } finally {
      setBusy(false)
    }
  }

  const handleClose = (event: React.MouseEvent | React.PointerEvent): void => {
    event.preventDefault()
    event.stopPropagation()
    onClose()
  }

  return (
    <motion.div
      className="no-drag absolute inset-2 z-50 flex max-h-[95%] flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-950/95 shadow-orb-glow backdrop-blur-xl light-panel"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/5 px-3 py-2.5">
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-sky-300/70">
            {t('appSettings.title')}
          </div>
          <div className="text-[11px] text-slate-400">{t('appSettings.saveHint')}</div>
        </div>
        <button
          type="button"
          className="no-drag rounded-lg px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={handleClose}
        >
          {t('appSettings.close')}
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto px-3 py-3">
        <Section title={t('appSettings.appearance')}>
          <Field label={t('appSettings.language')}>
            <select
              className="field"
              value={settings.language}
              disabled={busy}
              onChange={(e) => void patch({ language: e.target.value as LanguageCode })}
            >
              <option value="en">{t('appSettings.langEn')}</option>
              <option value="fa">{t('appSettings.langFa')}</option>
            </select>
          </Field>

          <Field label={t('appSettings.theme')}>
            <select
              className="field"
              value={settings.theme}
              disabled={busy}
              onChange={(e) => void patch({ theme: e.target.value as ThemeMode })}
            >
              <option value="dark">{t('appSettings.themeDark')}</option>
              <option value="light">{t('appSettings.themeLight')}</option>
              <option value="system">{t('appSettings.themeSystem')}</option>
            </select>
          </Field>

          <Field label={`${t('appSettings.orbSize')} (${settings.orbSize})`}>
            <input
              type="range"
              min={80}
              max={200}
              value={settings.orbSize}
              disabled={busy}
              className="w-full accent-cyan-400"
              onChange={(e) => void patch({ orbSize: Number(e.target.value) })}
            />
          </Field>

          <Field label={t('appSettings.animationIntensity')}>
            <select
              className="field"
              value={settings.animationIntensity}
              disabled={busy}
              onChange={(e) =>
                void patch({ animationIntensity: e.target.value as AnimationIntensity })
              }
            >
              <option value="low">{t('appSettings.intensityLow')}</option>
              <option value="medium">{t('appSettings.intensityMedium')}</option>
              <option value="high">{t('appSettings.intensityHigh')}</option>
            </select>
          </Field>
        </Section>

        <Section title={t('appSettings.system')}>
          <Toggle
            label={t('appSettings.alwaysOnTop')}
            checked={settings.alwaysOnTop}
            disabled={busy}
            onChange={(v) => void patch({ alwaysOnTop: v })}
          />
          <Toggle
            label={t('appSettings.startWithSystem')}
            checked={settings.startWithSystem}
            disabled={busy}
            onChange={(v) => void patch({ startWithSystem: v })}
          />
          <Toggle
            label={t('appSettings.notifications')}
            checked={settings.notificationsEnabled}
            disabled={busy}
            onChange={(v) => void patch({ notificationsEnabled: v })}
          />
          <Field label={t('appSettings.shortcut')}>
            <input
              className="field"
              value={settings.globalShortcut}
              disabled={busy}
              onChange={(e) => void patch({ globalShortcut: e.target.value.trim() })}
            />
          </Field>
          <Field label={t('appSettings.resourceUsage')}>
            <select
              className="field"
              value={settings.resourceUsage}
              disabled={busy}
              onChange={(e) =>
                void patch({
                  resourceUsage: e.target.value as AppSettings['resourceUsage']
                })
              }
            >
              <option value="balanced">{t('appSettings.resourceBalanced')}</option>
              <option value="performance">{t('appSettings.resourcePerformance')}</option>
              <option value="eco">{t('appSettings.resourceEco')}</option>
            </select>
          </Field>
        </Section>

        <Section title={t('appSettings.conversion')}>
          <Field label={`${t('appSettings.defaultQuality')} (${settings.defaultQuality})`}>
            <input
              type="range"
              min={1}
              max={100}
              value={settings.defaultQuality}
              disabled={busy}
              className="w-full accent-cyan-400"
              onChange={(e) => void patch({ defaultQuality: Number(e.target.value) })}
            />
          </Field>

          <Field label={t('appSettings.defaultOutput')}>
            <div className="flex gap-1">
              <input
                className="field flex-1"
                value={settings.defaultOutputDirectory}
                readOnly
                placeholder="—"
              />
              <button
                type="button"
                className="rounded-lg border border-white/10 px-2 text-[11px] text-slate-200 hover:bg-white/5"
                disabled={busy}
                onClick={async () => {
                  const result = await window.orb.dialog.pickDirectory()
                  if (result.ok && result.data) {
                    await patch({ defaultOutputDirectory: result.data })
                  }
                }}
              >
                {t('appSettings.browse')}
              </button>
              {settings.defaultOutputDirectory && (
                <button
                  type="button"
                  className="rounded-lg border border-white/10 px-2 text-[11px] text-slate-400 hover:bg-white/5"
                  disabled={busy}
                  onClick={() => void patch({ defaultOutputDirectory: '' })}
                >
                  {t('appSettings.clearPath')}
                </button>
              )}
            </div>
          </Field>
        </Section>

        <Section title={t('appSettings.general')}>
          <button
            type="button"
            className="mb-1.5 w-full rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-200 hover:bg-white/5"
            disabled={busy}
            onClick={() => {
              onClose()
              window.setTimeout(() => {
                void window.orb.window.resetPosition()
              }, 230)
            }}
          >
            {t('appSettings.resetPosition')}
          </button>
          <button
            type="button"
            className="mb-1.5 w-full rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-200 hover:bg-white/5"
            disabled={busy}
            onClick={() => void window.orb.history.clear()}
          >
            {t('appSettings.clearHistory')}
          </button>
          <button
            type="button"
            className="w-full rounded-xl border border-rose-400/20 px-3 py-2 text-xs text-rose-200 hover:bg-rose-500/10"
            disabled={busy}
            onClick={async () => {
              const result = await window.orb.settings.reset()
              if (result.ok) onChange(result.data)
            }}
          >
            {t('appSettings.resetAll')}
          </button>
        </Section>
      </div>

      <div className="shrink-0 border-t border-white/5 p-3">
        <button
          type="button"
          className="no-drag w-full rounded-xl bg-gradient-to-r from-cyan-500 to-violet-500 px-3 py-2.5 text-sm font-medium text-white"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={handleClose}
        >
          {t('appSettings.close')}
        </button>
      </div>
    </motion.div>
  )
}

function Section({
  title,
  children
}: {
  title: string
  children: ReactNode
}): JSX.Element {
  return (
    <section className="mb-3">
      <div className="mb-1.5 text-[10px] uppercase tracking-[0.18em] text-slate-500">
        {title}
      </div>
      <div className="space-y-2 rounded-xl border border-white/5 bg-white/5 p-2.5">
        {children}
      </div>
    </section>
  )
}

function Field({
  label,
  children
}: {
  label: string
  children: ReactNode
}): JSX.Element {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] text-slate-400">{label}</span>
      {children}
    </label>
  )
}

function Toggle({
  label,
  checked,
  disabled,
  onChange
}: {
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
}): JSX.Element {
  return (
    <label className="flex items-center justify-between gap-2 text-xs text-slate-200">
      <span>{label}</span>
      <input
        type="checkbox"
        className="accent-cyan-400"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  )
}
