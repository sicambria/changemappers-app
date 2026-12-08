'use client';

import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, CalendarPlus } from 'lucide-react';
import useSWR from 'swr';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { submitVoteAction, getPollByParticipantTokenAction } from '@/app/actions/scheduling';
import { ActionRequirements } from '@/components/ui/ActionRequirements';
import type { AvailabilityVote } from '@/lib/prisma-shared';
import { useFormDraft } from '@/hooks/useFormDraft';
import { withStaleActionRecovery } from '@/lib/run-resilient-action';
import RestoreDraftBanner from '@/components/shared/RestoreDraftBanner';
import {
  SCHEDULING_POLL_REFRESH_INTERVAL_MS as POLL_REFRESH_INTERVAL_MS,
  computeVoteTally,
  findConfirmedOption,
  voteColors,
  voteIcons,
} from './pollShared';
import { PollSlotGrid } from './PollSlotGrid';
import { PollResponseMatrix } from './PollResponseMatrix';
import { PollConfirmedBanner, PollCalendarDownload } from './PollConfirmedBanner';
import type {
  BasePollData,
  BaseTimeOption,
  PollResponse,
  VoteState,
} from './pollShared';

export { SCHEDULING_POLL_REFRESH_INTERVAL_MS } from './pollShared';

interface PollData extends BasePollData {
  timeOptions: BaseTimeOption[];
  responses: PollResponse[];
  hasUserVoted: boolean;
  userResponseId: string | null;
}

interface ParticipantPollViewClientProps {
  poll: PollData;
  participantToken: string;
}

export default function ParticipantPollViewClient({
  poll: initialPoll,
  participantToken,
}: Readonly<ParticipantPollViewClientProps>) {
  const { t, i18n } = useTranslation('scheduling');

  const [pollData, setPollData] = useState<PollData>(initialPoll);
  const [participantName, setParticipantName] = useState('');
  const [votes, setVotes] = useState<Record<string, VoteState>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showEditButton, setShowEditButton] = useState(initialPoll.hasUserVoted && !!initialPoll.confirmedTimeOptionId);
  const [editingResponse, setEditingResponse] = useState(false);
  const hasDirtyVotesRef = useRef(false);
  const voteRequirementsId = 'participant-poll-submit-requirements';
  const voteRequirements = [participantName.trim() ? null : t('common:actionRequirements.enterParticipantName')];

  const draft = { participantName, votes };
  const { restored, hasDraft, dismissed, clear, dismiss, flush } = useFormDraft(
    `vote:${initialPoll.id}`,
    draft,
  );

  function restoreDraft() {
    if (restored) {
      setParticipantName(restored.participantName);
      setVotes(restored.votes);
    }
    dismiss();
  }

  const { data: refreshedData } = useSWR(
    `poll-${participantToken}`,
    () => getPollByParticipantTokenAction(participantToken),
    {
      refreshInterval: POLL_REFRESH_INTERVAL_MS,
      refreshWhenHidden: false,
    },
  );

  useEffect(() => {
    if (refreshedData?.success && refreshedData.data) {
      setPollData(refreshedData.data);
    }
  }, [refreshedData]);

  useEffect(() => {
    setVotes((currentVotes) => {
      const nextVotes: Record<string, VoteState> = {};
      pollData.timeOptions.forEach((opt) => {
        nextVotes[opt.id] = currentVotes[opt.id] ?? 'UNAVAILABLE';
      });
      return nextVotes;
    });
  }, [pollData.timeOptions]);

  const cycleVote = (timeOptionId: string) => {
    hasDirtyVotesRef.current = true;
    setVotes((prev) => {
      const current = prev[timeOptionId] || 'UNAVAILABLE';
      let next: VoteState;
      if (current === 'UNAVAILABLE') {
        next = 'AVAILABLE';
      } else if (current === 'AVAILABLE') {
        next = 'IF_NEEDED';
      } else {
        next = 'UNAVAILABLE';
      }
      return { ...prev, [timeOptionId]: next };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const votesArray = Object.entries(votes).map(([timeOptionId, vote]) => ({
      timeOptionId,
      vote: vote as AvailabilityVote,
    }));

    const result = await withStaleActionRecovery(
      () =>
        submitVoteAction({
          pollId: pollData.id,
          participantName,
          participantToken: crypto.randomUUID(),
          pollToken: participantToken,
          votes: votesArray,
        }),
      { flushDraft: flush },
    );

    if (!result) {
      setIsSubmitting(false);
      return;
    }

    if (result.success) {
      const refreshed = await getPollByParticipantTokenAction(participantToken);
      if (refreshed.success && refreshed.data) {
        setPollData(refreshed.data);
        setShowEditButton(true);
        hasDirtyVotesRef.current = false;
        setEditingResponse(false);
        clear();
      }
    } else {
      // AUDIT-20260613-022: a rejected vote (e.g. poll already confirmed) was
      // previously invisible; surface a localized error and keep the form intact.
      toast.error(t('errors.voteFailed'));
    }

    setIsSubmitting(false);
  };

  const confirmedOption = findConfirmedOption(
    pollData.timeOptions,
    pollData.confirmedTimeOptionId,
  );

  const { countsByOption, bestOptionIds } = computeVoteTally(
    pollData.timeOptions,
    pollData.responses,
  );

  if (confirmedOption && !editingResponse) {
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-100 mb-4">
              <CheckCircle2 className="h-8 w-8 text-emerald-600" />
            </div>
            <h2 className="text-xl font-bold text-gray-900 mb-2">{t('vote.alreadyConfirmed')}</h2>
            <p className="text-gray-500 text-sm">{t('vote.confirmedTime')}</p>
          </div>

          <PollConfirmedBanner
            title={pollData.title}
            startTime={confirmedOption.startTime}
            endTime={confirmedOption.endTime}
            timezone={pollData.timezone}
            locale={i18n.resolvedLanguage || 'en'}
            locationText={pollData.location}
            locationRowClassName="flex items-center gap-3 mt-3 pt-3 border-t border-emerald-200"
          />

          <div className="flex gap-3">
            <PollCalendarDownload
              title={pollData.title}
              startTime={confirmedOption.startTime}
              endTime={confirmedOption.endTime}
              location={pollData.location}
              className="flex-1"
            >
              <Button variant="primary" className="w-full">
                <CalendarPlus className="h-4 w-4 mr-2" />
                {t('organizer.downloadCalendar')}
              </Button>
            </PollCalendarDownload>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900 mb-1">{pollData.title}</h1>
          {pollData.description && (
            <p className="text-gray-600 text-sm mb-2">{pollData.description}</p>
          )}
          <p className="text-gray-500 text-sm">
            {t('vote.createdBy', { name: pollData.organizerName })}
          </p>
        </div>

        {showEditButton && !editingResponse && (
          <div className="mb-4 p-3 bg-emerald-50 rounded-lg border border-emerald-200">
            <p className="text-sm text-emerald-700 mb-2">{t('vote.responseSaved')}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditingResponse(true)}
            >
              {t('vote.editResponse')}
            </Button>
          </div>
        )}

        {!pollData.hasUserVoted || editingResponse ? (
          <>
          {hasDraft && !dismissed && (
            <RestoreDraftBanner onRestore={restoreDraft} onDiscard={clear} />
          )}
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('vote.enterName')}
              </label>
              <input
                type="text"
                value={participantName}
                onChange={(e) => setParticipantName(e.target.value)}
                placeholder={t('vote.namePlaceholder')}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                required
              />
            </div>

            <div>
              <h3 className="text-sm font-medium text-gray-700 mb-3">{t('vote.availability')}</h3>
              <PollSlotGrid
                timeOptions={pollData.timeOptions}
                timezone={pollData.timezone}
                locale={i18n.resolvedLanguage || 'en'}
                bestOptionIds={bestOptionIds}
                cornerLabel={null}
                columnClassName="min-w-[80px]"
              >
                <tr>
                  <td className="pr-4"></td>
                  {pollData.timeOptions.map((opt) => {
                    const counts = countsByOption[opt.id];
                    return (
                      <td key={opt.id} className="text-center py-2 px-2">
                        <div className={`text-xs ${bestOptionIds.includes(opt.id) ? 'text-emerald-700 font-medium' : 'text-gray-500'}`}>
                          {counts.available} {t('results.availableCount', { count: counts.available }).split(' ')[1]}
                        </div>
                        {counts.ifNeeded > 0 && (
                          <div className="text-xs text-amber-600">
                            +{counts.ifNeeded} {t('vote.ifNeeded')}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="pr-4 py-2">
                    <span className="text-sm text-gray-700">{participantName || t('vote.namePlaceholder')}</span>
                  </td>
                  {pollData.timeOptions.map((opt) => {
                    const voteState = votes[opt.id] || 'UNAVAILABLE';
                    return (
                      <td key={opt.id} className="text-center py-2 px-2">
                        <button
                          type="button"
                          onClick={() => cycleVote(opt.id)}
                          className={`w-10 h-10 rounded-lg border-2 flex items-center justify-center transition-all ${voteColors[voteState]}`}
                        >
                          {voteIcons[voteState]}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              </PollSlotGrid>
              <div className="flex items-center gap-4 mt-3 text-xs text-gray-500">
                <div className="flex items-center gap-1">
                  <div className="w-4 h-4 rounded bg-emerald-100 border border-emerald-400" />
                  <span>{t('vote.available')}</span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="w-4 h-4 rounded bg-amber-100 border border-amber-400" />
                  <span>{t('vote.ifNeeded')}</span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="w-4 h-4 rounded bg-gray-100 border border-gray-300" />
                  <span>{t('vote.unavailable')}</span>
                </div>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              isLoading={isSubmitting}
              disabled={!participantName.trim()}
              disabledReasonId={voteRequirementsId}
            >
              {isSubmitting ? t('vote.updating') : t('vote.submitVote')}
            </Button>
            <ActionRequirements id={voteRequirementsId} requirements={voteRequirements} />
          </form>
          </>
        ) : null}

        {pollData.responses.length > 0 && !editingResponse && (
          <div className="mt-6 pt-6 border-t border-gray-200">
            <h3 className="text-sm font-medium text-gray-700 mb-3">{t('results.participants')}</h3>
            <PollSlotGrid
              timeOptions={pollData.timeOptions}
              timezone={pollData.timezone}
              locale={i18n.resolvedLanguage || 'en'}
              bestOptionIds={bestOptionIds}
              cornerLabel={t('results.participants')}
              compactHeaders
            >
              <PollResponseMatrix
                responses={pollData.responses}
                timeOptions={pollData.timeOptions}
              />
            </PollSlotGrid>
          </div>
        )}

        {pollData.responses.length === 0 && !editingResponse && (
          <div className="text-center py-8 text-gray-500 text-sm">
            {t('vote.noResponses')}
          </div>
        )}
      </div>
    </div>
  );
}
