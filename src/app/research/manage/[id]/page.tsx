import { notFound, redirect } from 'next/navigation';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/get-current-user';
import ManageResearchClient from './ManageResearchClient';
import { pickTier0Inquiry } from './tier0-inquiry';

export const dynamic = 'force-dynamic';
export default async function ManageResearchPage({params}:Readonly<{params:Promise<{id:string}>}>) {
 const {id}=await params; const auth=await getCurrentUser(); if(!auth.success) redirect('/login');
 const mission=await prisma.researchMission.findUnique({where:{id},include:{initiative:{select:{createdById:true,roles:{where:{userId:auth.data.id,roleType:'COORDINATOR',leftAt:null},select:{id:true}},updates:{orderBy:{createdAt:'desc'},take:30,select:{id:true,narrative:true,publishedAt:true,authorId:true,publicConsentAt:true}}}},findings:{orderBy:{createdAt:'desc'},take:30,select:{id:true,claim:true,status:true}}}});
 if (!mission) notFound();
 if (mission.initiative.createdById !== auth.data.id && !mission.initiative.roles.length) redirect('/research');
 return <ManageResearchClient currentUserId={auth.data.id} mission={{...pickTier0Inquiry(mission),id:mission.id,question:mission.question,status:mission.status,publishedAt:mission.publishedAt,consentConfirmed:mission.consentConfirmed,privacyRisk:mission.privacyRisk,harmRisk:mission.harmRisk,powerPressureRisk:mission.powerPressureRisk,riskResolution:mission.riskResolution,capabilityGained:mission.capabilityGained,capabilityGainedPublishedAt:mission.capabilityGainedPublishedAt,whatShouldContinue:mission.whatShouldContinue,whatShouldContinuePublishedAt:mission.whatShouldContinuePublishedAt,adaptationForOthers:mission.adaptationForOthers,adaptationForOthersPublishedAt:mission.adaptationForOthersPublishedAt,updates:mission.initiative.updates,findings:mission.findings}}/>;
}
