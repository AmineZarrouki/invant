import { NextResponse } from 'next/server';
import {
  getSales,
  getEquipment,
  getDeletions,
  getMonthlyIncomes,
  upsertMonthlyIncomeMeta,
  computeInventoryStats,
} from '@/lib/db';

export async function GET() {
  try {
    const sales = await getSales();
    const monthlyIncomes = await getMonthlyIncomes(sales);
    return NextResponse.json({ success: true, monthlyIncomes });
  } catch (error) {
    console.error('API Monthly Income GET error:', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors du chargement des revenus mensuels' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const { monthKey, manualIncome, extraCharges, notes } = body;

    if (!monthKey || typeof monthKey !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)) {
      return NextResponse.json(
        { success: false, error: 'Format de mois invalide (attendu: YYYY-MM)' },
        { status: 400 }
      );
    }

    const { record, monthlyIncomes } = await upsertMonthlyIncomeMeta({
      monthKey,
      manualIncome: manualIncome !== undefined ? Number(manualIncome) || 0 : undefined,
      extraCharges: extraCharges !== undefined ? Math.max(0, Number(extraCharges) || 0) : undefined,
      notes: notes !== undefined ? String(notes).trim() : undefined,
    });

    const [equipment, sales, deletions] = await Promise.all([
      getEquipment(),
      getSales(),
      getDeletions(),
    ]);
    const stats = computeInventoryStats(equipment, sales, deletions, monthlyIncomes);

    return NextResponse.json({
      success: true,
      record,
      monthlyIncomes,
      stats,
    });
  } catch (error: any) {
    console.error('API Monthly Income PUT error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Erreur lors de la sauvegarde du revenu mensuel' },
      { status: 400 }
    );
  }
}

export const POST = PUT;
