import { NextResponse } from 'next/server';
import { refundSale, computeLiveStats } from '@/lib/db';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const result = await refundSale(id);

    const ctx = await computeLiveStats();

    return NextResponse.json({
      success: true,
      refundedSale: result.refundedSale,
      equipment: ctx.equipment,
      sales: ctx.sales,
      monthlyIncomes: ctx.monthlyIncomes,
      stats: ctx.stats,
    });
  } catch (error: any) {
    console.error('API Sales DELETE error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Erreur lors de l’annulation de la vente' },
      { status: 400 }
    );
  }
}
