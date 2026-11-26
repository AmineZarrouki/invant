import { NextResponse } from 'next/server';
import { recordPackSale, getEquipment, getSales, getDeletions, getPacks, getMonthlyIncomes, computeInventoryStats } from '@/lib/db';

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

    const [equipment, sales, deletions, packs] = await Promise.all([
      getEquipment(),
      getSales(),
      getDeletions(),
      getPacks(),
    ]);
    const monthlyIncomes = await getMonthlyIncomes(sales);
    const stats = computeInventoryStats(equipment, sales, deletions, monthlyIncomes);

    return NextResponse.json({
      success: true,
      sales: result.sales,
      allSales: sales,
      packName: result.pack.name,
      totalPackPrice: result.pack.totalPackPrice,
      updatedEquipment: result.updatedEquipment,
      equipment,
      packs,
      monthlyIncomes,
      stats,
    });
  } catch (error: any) {
    console.error('API Packs SELL error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Erreur lors de la vente du pack' },
      { status: 400 }
    );
  }
}
