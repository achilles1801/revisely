// What was marked on the memorizing page, said on the screen it returned to (MEM-16): View opens the day, Undo takes it back.

import React from 'react';
import { Alert } from 'react-native';
import { useApp } from '../../context/AppContext';
import { t } from '../../i18n';
import { say, useSaid } from '../../lib/memorizing/said';
import { logger } from '../../lib/logger';
import { UndoToast } from '../revision/UndoToast';

export function MemorizedToast({ bottomInset, onView }: { bottomInset: number; onView: (day: string) => void }) {
  const { user } = useApp();
  const last = useSaid();
  const said = last && last.uid === user?.id ? last : null;
  return (
    <UndoToast
      visible={said != null}
      message={said?.text ?? ''}
      duration={6000}
      bottomInset={bottomInset}
      onDismiss={() => say(null)}
      secondAction={
        said
          ? {
              label: t('recordings.saved.view'),
              onPress: () => {
                say(null);
                onView(said.day);
              },
              testID: 'memorized-view',
            }
          : undefined
      }
      onUndo={
        said?.undo
          ? () => {
              const { undo } = said;
              say(null);
              undo?.().catch((err) => {
                logger.warn('Could not undo what was marked', err);
                Alert.alert(t('activity.memorizing.page.undoFailed'), t('common.pleaseTryAgain'));
              });
            }
          : undefined
      }
    />
  );
}
