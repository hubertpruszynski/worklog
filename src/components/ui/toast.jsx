import { useLanguage } from '@/i18n/LanguageProvider.jsx'
import { Toast as Primitive } from 'radix-ui'
import { Button } from './button'

export function Toast({ dismiss, undo, children }) {
  const { t } = useLanguage()
  return <Primitive.Provider label={t('common.notification')} duration={5000}>
    <Primitive.Root className="toast" onOpenChange={open => { if (!open) dismiss() }}>
      <Primitive.Description>{children}</Primitive.Description>
      {undo && <Primitive.Action asChild altText={t('common.undoChange')}>
        <Button onClick={undo}>{t('common.undo')}</Button>
      </Primitive.Action>}
    </Primitive.Root>
    <Primitive.Viewport label={t('common.viewport', { hotkey: '{hotkey}' })} className="toastViewport" />
  </Primitive.Provider>
}
