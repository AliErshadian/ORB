import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'
import fa from './locales/fa.json'
import type { LanguageCode } from '@shared/types'

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    fa: { translation: fa }
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false
  }
})

export async function applyLanguage(language: LanguageCode): Promise<void> {
  await i18n.changeLanguage(language)
  document.documentElement.lang = language
  document.documentElement.dir = language === 'fa' ? 'rtl' : 'ltr'
  document.body.classList.toggle('font-persian', language === 'fa')
}

export default i18n
