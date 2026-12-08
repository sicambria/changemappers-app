import type { BaseTimeOption, PollResponse, VoteState } from './pollShared';
import { voteColors, voteIcons } from './pollShared';

/**
 * Shared read-only vote badge: one cell of the response matrix. The
 * interactive voting buttons (participant vote form) are a different concept
 * and stay in the participant client.
 */
export function PollVoteBadge(props: Readonly<{ voteState: VoteState }>) {
  return (
    <div
      className={`inline-flex w-6 h-6 rounded items-center justify-center ${voteColors[props.voteState]}`}
    >
      {voteIcons[props.voteState]}
    </div>
  );
}

interface PollResponseMatrixProps {
  responses: PollResponse[];
  timeOptions: BaseTimeOption[];
  nameCellClassName?: string;
}

/**
 * Shared read-only response matrix: one row per participant response with a
 * vote badge per slot. Composed by both the organizer view and the participant
 * results section; role-specific rows (tallies, voting controls) stay in each
 * client.
 */
export function PollResponseMatrix(props: Readonly<PollResponseMatrixProps>) {
  return props.responses.map((response) => (
    <tr key={response.id} className="border-t border-gray-100">
      <td className={props.nameCellClassName ?? 'py-2 pr-4 text-sm text-gray-900'}>
        {response.participantName}
      </td>
      {props.timeOptions.map((opt) => {
        const vote = response.votes.find((v) => v.timeOptionId === opt.id);
        const voteState = (vote?.vote as VoteState) || 'UNAVAILABLE';
        return (
          <td key={opt.id} className="text-center py-2 px-2">
            <PollVoteBadge voteState={voteState} />
          </td>
        );
      })}
    </tr>
  ));
}
