'use client';

import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Calendar, CheckCircle2, CalendarPlus, ShieldCheck, Users } from 'lucide-react';
import useSWR from 'swr';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import {
  confirmTimeAction,
  unconfirmTimeAction,
  getPollByOrganizerTokenAction,
} from '@/app/actions/scheduling';
import {
  SCHEDULING_POLL_REFRESH_INTERVAL_MS,
  computeVoteTally,
  findConfirmedOption,
  formatDateTime,
  formatTime,
} from './pollShared';
import { PollSlotGrid } from './PollSlotGrid';
import { PollResponseMatrix } from './PollResponseMatrix';
import { PollConfirmedBanner, PollCalendarDownload } from './PollConfirmedBanner';
import type {
  BasePollData,
  BaseTimeOption,
  PollResponse,
} from './pollShared';

interface OrganizerTimeOption extends BaseTimeOption {
  _count?: { votes: number };
}

interface PollData extends BasePollData {
  timeOptions: OrganizerTimeOption[];
  responses: PollResponse[];
  totalInvited: number;
}

interface OrganizerPollViewClientProps {
  poll: PollData;
  organizerToken: string;
}

export default function OrganizerPollViewClient({
  poll: initialPoll,
  organizerToken,
}: Readonly<OrganizerPollViewClientProps>) {
  const { t, i18n } = useTranslation('scheduling');

  const [pollData, setPollData] = useState<PollData>(initialPoll);
  const [confirmingOption, setConfirmingOption] = useState<string | null>(null);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isUnconfirming, setIsUnconfirming] = useState(false);

  const { data: refreshedData } = useSWR(
    `poll-organizer-${organizerToken}`,
    () => getPollByOrganizerTokenAction(organizerToken),
    {
      refreshInterval: SCHEDULING_POLL_REFRESH_INTERVAL_MS,
      refreshWhenHidden: false,
    },
  );

  useEffect(() => {
    if (refreshedData?.success && refreshedData.data) {
      setPollData(refreshedData.data);
    }
  }, [refreshedData]);

  const handleConfirmClick = (optionId: string) => {
    setConfirmingOption(optionId);
    setShowConfirmDialog(true);
  };

  const handleConfirm = async () => {
    if (!confirmingOption) return;
    setIsConfirming(true);
    const result = await confirmTimeAction({
      pollId: pollData.id,
      timeOptionId: confirmingOption,
      organizerToken,
    });
    if (result.success) {
      const refreshed = await getPollByOrganizerTokenAction(organizerToken);
      if (refreshed.success && refreshed.data) {
        setPollData(refreshed.data);
      }
      setShowConfirmDialog(false);
      setConfirmingOption(null);
    } else {
      // AUDIT-20260613-022: surface confirm failures instead of silently closing
      // the dialog as if the time were confirmed; keep the dialog open to retry.
      toast.error(t('errors.confirmFailed'));
    }
    setIsConfirming(false);
  };

  const handleUnconfirm = async () => {
    setIsUnconfirming(true);
    // AUDIT-20260613-022: previously the result was discarded entirely and a
    // refresh ran regardless; now check it and surface failure.
    const result = await unconfirmTimeAction({ pollId: pollData.id, organizerToken });
    if (result.success) {
      const refreshed = await getPollByOrganizerTokenAction(organizerToken);
      if (refreshed.success && refreshed.data) {
        setPollData(refreshed.data);
      }
    } else {
      toast.error(t('errors.unconfirmFailed'));
    }
    setIsUnconfirming(false);
  };

  const confirmedOption = findConfirmedOption(
    pollData.timeOptions,
    pollData.confirmedTimeOptionId,
  );

  const { countsByOption, bestOptionIds } = computeVoteTally(
    pollData.timeOptions,
    pollData.responses,
  );

  const pendingCount = Math.max(0, pollData.totalInvited - pollData.responses.length);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
        <div className="flex items-start justify-between mb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <ShieldCheck className="h-5 w-5 text-amber-500" />
              <span className="text-xs text-amber-600 font-medium">{t('organizer.title')}</span>
            </div>
            <h1 className="text-2xl font-bold text-gray-900">{pollData.title}</h1>
            {pollData.description && (
              <p className="text-gray-600 text-sm mt-1">{pollData.description}</p>
            )}
          </div>
          <div className="flex items-center gap-1 text-xs text-gray-500">
            <Users className="h-4 w-4" />
            <span>{pollData.responses.length} {t('organizer.responses').toLowerCase()}</span>
          </div>
        </div>

        {pendingCount > 0 && !pollData.confirmedTimeOptionId && (
          <div className="mb-4 p-3 bg-amber-50 rounded-lg border border-amber-200">
            <p className="text-sm text-amber-700">
              {t('organizer.pendingResponses', { count: pendingCount })}
            </p>
          </div>
        )}

        {confirmedOption ? (
          <PollConfirmedBanner
            title={pollData.title}
            startTime={confirmedOption.startTime}
            endTime={confirmedOption.endTime}
            timezone={pollData.timezone}
            locale={i18n.resolvedLanguage || 'en'}
            header={
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <span className="font-medium text-emerald-900">{t('organizer.confirmed')}</span>
              </div>
            }
            locationText={
              pollData.location
                ? t('organizer.shareLocation', { location: pollData.location })
                : null
            }
            detailsClassName="flex items-center gap-3 mb-3"
            actions={
              <>
                <PollCalendarDownload
                  title={pollData.title}
                  startTime={confirmedOption.startTime}
                  endTime={confirmedOption.endTime}
                  location={pollData.location}
                >
                  <Button variant="outline" size="sm">
                    <CalendarPlus className="h-4 w-4 mr-2" />
                    {t('organizer.downloadCalendar')}
                  </Button>
                </PollCalendarDownload>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleUnconfirm}
                  isLoading={isUnconfirming}
                >
                  {t('organizer.unconfirm')}
                </Button>
              </>
            }
          />
        ) : null}

        {!pollData.confirmedTimeOptionId && (
          <>
            <PollSlotGrid
              timeOptions={pollData.timeOptions}
              timezone={pollData.timezone}
              locale={i18n.resolvedLanguage || 'en'}
              bestOptionIds={bestOptionIds}
              cornerLabel={t('results.participants')}
              columnClassName="min-w-[100px]"
              containerClassName="overflow-x-auto mb-4"
            >
              <tr className="border-t border-gray-100">
                <td className="py-2 pr-4 text-xs text-gray-500">{t('results.participants')}</td>
                {pollData.timeOptions.map((opt) => {
                  const counts = countsByOption[opt.id];
                  return (
                    <td key={opt.id} className="text-center py-2 px-2">
                      <div className={`text-sm ${bestOptionIds.includes(opt.id) ? 'text-emerald-700 font-medium' : 'text-gray-700'}`}>
                        {counts.available}
                      </div>
                      {counts.ifNeeded > 0 && (
                        <div className="text-xs text-amber-600">
                          +{counts.ifNeeded}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
              <PollResponseMatrix
                responses={pollData.responses}
                timeOptions={pollData.timeOptions}
              />
            </PollSlotGrid>

            {bestOptionIds.length > 0 && (
              <div className="text-center text-sm text-emerald-700 font-medium mb-4">
                {t('results.bestTime')}: {bestOptionIds.map((id) => {
                  const opt = pollData.timeOptions.find((o) => o.id === id);
                  return opt ? formatDateTime(opt.startTime, pollData.timezone, i18n.resolvedLanguage || 'en') : '';
                }).join(', ')}
              </div>
            )}

            <div className="border-t border-gray-200 pt-4">
              <h4 className="text-sm font-medium text-gray-700 mb-3">{t('organizer.confirmTime')}</h4>
              <div className="grid gap-2 sm:grid-cols-2">
                {pollData.timeOptions.map((opt) => (
                  <Button
                    key={opt.id}
                    variant={bestOptionIds.includes(opt.id) ? 'primary' : 'outline'}
                    size="sm"
                    onClick={() => handleConfirmClick(opt.id)}
                    className="justify-start"
                  >
                    <Calendar className="h-4 w-4 mr-2" />
                    {formatDateTime(opt.startTime, pollData.timezone, i18n.resolvedLanguage || 'en')}
                    {opt.endTime && ` – ${formatTime(opt.endTime, pollData.timezone, i18n.resolvedLanguage || 'en')}`}
                  </Button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      <Modal
        isOpen={showConfirmDialog && Boolean(confirmingOption)}
        onClose={() => {
          setShowConfirmDialog(false);
          setConfirmingOption(null);
        }}
        ariaLabelledBy="organizer-confirm-dialog-title"
        closeOnEscape={!isConfirming}
        closeOnBackdropClick={!isConfirming}
        className="max-w-md"
      >
        {confirmingOption && (
          <div className="bg-white rounded-xl shadow-lg w-full p-6">
            <h3 id="organizer-confirm-dialog-title" className="text-lg font-bold text-gray-900 mb-3">{t('organizer.confirmDialogTitle')}</h3>
            <p className="text-sm text-gray-600 mb-6">
              {t('organizer.confirmDialogMessage', {
                date: formatDateTime(
                  pollData.timeOptions.find((o) => o.id === confirmingOption)!.startTime,
                  pollData.timezone,
                  i18n.resolvedLanguage || 'en'
                ),
              })}
            </p>
            <div className="flex gap-3">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setShowConfirmDialog(false);
                  setConfirmingOption(null);
                }}
              >
                {t('organizer.cancelButton')}
              </Button>
              <Button
                variant="primary"
                className="flex-1"
                onClick={handleConfirm}
                isLoading={isConfirming}
              >
                {t('organizer.confirmButton')}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
