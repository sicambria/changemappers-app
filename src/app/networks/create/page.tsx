import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/app/actions/auth';
import { NetworkForm } from '@/components/features/networks/NetworkForm';

export default async function CreateNetworkPage() {
    const currentUser = await getCurrentUser();
    if (!currentUser.success || !currentUser.data) {
        redirect('/login');
    }

    return (
        <div className="container mx-auto py-8 px-4">
            <NetworkForm />
        </div>
    );
}
