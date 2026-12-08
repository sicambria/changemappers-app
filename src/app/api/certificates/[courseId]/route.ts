import { NextResponse } from 'next/server';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/get-current-user';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const auth = await getCurrentUser();
  if (!auth.success || !auth.data) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = auth.data.id;

  const cert = await prisma.certificate.findUnique({
    where: { courseId_userId: { courseId, userId } },
    select: { id: true, issuedAt: true },
  });
  if (!cert) {
    return NextResponse.json({ error: 'Certificate not issued' }, { status: 404 });
  }

  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: { title: true, slug: true },
  });
  if (!course) {
    return NextResponse.json({ error: 'Course not found' }, { status: 404 });
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { displayName: true, name: true },
  });
  const learnerName = user?.displayName || user?.name || 'Learner';

  // Generate QR code pointing to verification URL
  const verifyUrl = `https://changemappers.org/certificates/${cert.id}`;
  const qrBuffer = await QRCode.toBuffer(verifyUrl, { type: 'png', width: 120 });

  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 50 });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));

  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  // Title
  doc.fontSize(32).font('Helvetica-Bold').text('Certificate of Completion', { align: 'center' });
  doc.moveDown(1);
  doc.fontSize(16).font('Helvetica').text('This certifies that', { align: 'center' });
  doc.moveDown(0.5);
  doc.fontSize(24).font('Helvetica-Bold').text(learnerName, { align: 'center' });
  doc.moveDown(0.5);
  doc.fontSize(16).font('Helvetica').text('has successfully completed', { align: 'center' });
  doc.moveDown(0.5);
  doc.fontSize(20).font('Helvetica-Bold').text(course.title, { align: 'center' });
  doc.moveDown(1);
  doc.fontSize(12).font('Helvetica').text(`Issued on ${cert.issuedAt.toLocaleDateString()}`, { align: 'center' });
  doc.moveDown(2);

  // QR code
  doc.image(qrBuffer, doc.page.width / 2 - 60, doc.y, { width: 120 });
  doc.moveDown(8);
  doc.fontSize(8).text(`Verify: ${verifyUrl}`, { align: 'center' });

  doc.end();
  const pdfBuffer = await done;

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="certificate-${course.slug}.pdf"`,
      'Content-Length': String(pdfBuffer.length),
    },
  });
}
