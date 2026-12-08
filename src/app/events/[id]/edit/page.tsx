import { EventForm } from '@/components/features/events/EventForm';
import { getEventAction } from '@/app/actions/event';
import { getCurrentUser } from '@/app/actions/auth';
import { notFound, redirect } from 'next/navigation';
import type { ComponentProps } from 'react';

// WAVE-A BRIDGE (exception for orchestrator adjudication): the EventForm union
// does not cover every EventCategory (OPEN_SPACE/OPEN_DAY/RETREAT pass through
// unchecked — pre-existing). Wave C (forms) owns the exhaustive mapping.
type EventFormInitial = NonNullable<ComponentProps<typeof EventForm>['initialData']>;

interface EditEventPageProps {
    params: Promise<{ id: string }>;
}

export default async function EditEventPage({ params }: Readonly<EditEventPageProps>) {
    const { id } = await params;

    const [eventRes, userRes] = await Promise.all([
        getEventAction(id),
        getCurrentUser()
    ]);

    if (!eventRes.success || !eventRes.data) {
        notFound();
    }

    const user = userRes.data?.user;
    if (!user || user?.id !== eventRes.data.host?.id) {
        redirect(`/events/${id}`);
    }

    const { data } = eventRes;

    // Transform API data to Form data
    const startDate = new Date(data.startDate);
    const endDate = data.endDate ? new Date(data.endDate) : undefined;

    const initialData = {
        title: data.title,
        description: data.description || '',
        type: (data.category === 'MEETUP' ? 'GATHERING' : data.category) as EventFormInitial['type'],
        startDate: startDate.toISOString().split('T')[0],
        startTime: startDate.toTimeString().split(' ')[0].substring(0, 5),
        endDate: endDate ? endDate.toISOString().split('T')[0] : '',
        endTime: endDate ? endDate.toTimeString().split(' ')[0].substring(0, 5) : '',
        location: data.location || '',
        isOnline: data.isOnline,
        onlineLink: data.onlineLink || '',
        maxAttendees: data.capacity as EventFormInitial['maxAttendees'],
        isPublic: data.type === 'PUBLIC',
        causeIds: (data.causes ?? []).map((cause) => cause.id),
        coverImage: data.coverImage || '',
        id: data.id
    };

    return (
        <div className="container mx-auto py-8 px-4">
            <EventForm initialData={initialData} isEditMode={true} currentUserId={user.id} />
        </div>
    );
}
