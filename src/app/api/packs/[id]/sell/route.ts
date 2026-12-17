import { NextResponse } from 'next/server';
import { recordPackSale, getPacks, computeLiveStats } from '@/lib/db';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { buyerName, paymentMethod, notes, variantSelections } = body;

    const result = await recordPackSale(id, {
      buyerName,
      paymentMethod,
      notes,
      variantSelections,
    });

    const [ctx, packs] = await Promise.all([computeLiveStats(), getPacks()]);

    return NextResponse.json({
      success: true,
      sales: result.sales,
      allSales: ctx.sales,
      packName: result.pack.name,
      totalPackPrice: result.pack.totalPackPrice,
      updatedEquipment: result.updatedEquipment,
      equipment: ctx.equipment,
      packs,
      monthlyIncomes: ctx.monthlyIncomes,
      stats: ctx.stats,
    });
  } catch (error: any) {
    console.error('API Packs SELL error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Erreur lors de la vente du pack' },
      { status: 400 }
    );
  }
}
