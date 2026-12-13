'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Headset, MessageCircle, PhoneCall } from 'lucide-react';
import { CallbackForm } from '@/components/domain/callback-form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from '@/components/ui/dropdown';

export const WHATSAPP_URL = 'https://wa.me/8800000000000';

/** One icon offering callback + WhatsApp, for pages where the floating buttons would be in the way. */
export function ContactMenu({ className }: { className?: string }) {
  const t = useTranslations();
  const [callbackOpen, setCallbackOpen] = React.useState(false);
  return (
    <>
      <Dropdown>
        <DropdownTrigger asChild>
          <Button
            variant="secondary"
            size="icon"
            className={className}
            aria-label={`${t('callback.title')} / ${t('callback.whatsapp')}`}
          >
            <Headset />
          </Button>
        </DropdownTrigger>
        <DropdownContent>
          <DropdownItem className="min-h-[44px]" onSelect={() => setCallbackOpen(true)}>
            <PhoneCall className="size-4" aria-hidden />
            {t('callback.title')}
          </DropdownItem>
          <DropdownItem className="min-h-[44px]" asChild>
            <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer nofollow">
              <MessageCircle className="size-4" aria-hidden />
              {t('callback.whatsapp')}
            </a>
          </DropdownItem>
        </DropdownContent>
      </Dropdown>
      <Dialog open={callbackOpen} onOpenChange={setCallbackOpen}>
        <DialogContent
          title={t('callback.title')}
          description={t('callback.subtitle')}
          closeLabel={t('actions.close')}
        >
          <CallbackForm onDone={() => setCallbackOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
