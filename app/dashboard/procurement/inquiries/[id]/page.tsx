import { ProcurementInquiriesPage } from '@/features/procurement-bid/ProcurementInquiriesPage';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProcurementInquiriesPage inquiryId={id} />;
}
