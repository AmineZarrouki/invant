import { NextResponse } from 'next/server';
import {
  getPacks,
  saveEquipmentList,
  saveSalesList,
  savePacksList,
  saveDeletionsList,
  saveExpensesList,
  saveCashConfig,
  syncMonthlyIncomesWithSales,
  computeLiveStats,
} from '@/lib/db';

export async function GET() {
  try {
    const [ctx, packs] = await Promise.all([computeLiveStats(), getPacks()]);
    const payload = {
      version: '2.1',
      exportedAt: new Date().toISOString(),
      equipment: ctx.equipment,
      sales: ctx.sales,
      packs,
      deletions: ctx.deletions,
      monthlyIncomes: ctx.monthlyIncomes,
      expenses: ctx.expenses,
      initialCashBalance: ctx.cashConfig.initialCashBalance,
      cashBaselineNetFlow: ctx.cashConfig.baselineNetFlow,
      ...(ctx.cashConfig.calibratedAt ? { cashCalibratedAt: ctx.cashConfig.calibratedAt } : {}),
    };
    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="kickboxing-inventory-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      },
    });
  } catch (error) {
    console.error('API Backup GET error:', error);
    return NextResponse.json({ success: false, error: 'Erreur lors de l’export' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const data = await request.json();
    if (!Array.isArray(data.equipment)) {
      return NextResponse.json(
        { success: false, error: 'Format JSON invalide: equipment manquant' },
        { status: 400 }
      );
    }

    await saveEquipmentList(data.equipment);
    if (Array.isArray(data.sales)) {
      await saveSalesList(data.sales);
    }
    if (Array.isArray(data.packs)) {
      await savePacksList(data.packs);
    }
    if (Array.isArray(data.deletions)) {
      await saveDeletionsList(data.deletions);
    }
    if (Array.isArray(data.expenses)) {
      await saveExpensesList(data.expenses);
    }
    if (typeof data.initialCashBalance === 'number' && Number.isFinite(data.initialCashBalance)) {
      await saveCashConfig({
        initialCashBalance: data.initialCashBalance,
        baselineNetFlow:
          typeof data.cashBaselineNetFlow === 'number' && Number.isFinite(data.cashBaselineNetFlow)
            ? data.cashBaselineNetFlow
            : 0,
        ...(data.cashCalibratedAt ? { calibratedAt: String(data.cashCalibratedAt) } : {}),
      });
    }

    const [ctx0, packs] = await Promise.all([computeLiveStats(), getPacks()]);
    const monthlyIncomes = Array.isArray(data.monthlyIncomes)
      ? await syncMonthlyIncomesWithSales(ctx0.sales, data.monthlyIncomes)
      : ctx0.monthlyIncomes;
    const ctx = Array.isArray(data.monthlyIncomes)
      ? await computeLiveStats({
          equipment: ctx0.equipment,
          sales: ctx0.sales,
          deletions: ctx0.deletions,
          expenses: ctx0.expenses,
          cashConfig: ctx0.cashConfig,
          monthlyIncomes,
        })
      : ctx0;

    return NextResponse.json({
      success: true,
      equipment: ctx.equipment,
      sales: ctx.sales,
      packs,
      deletions: ctx.deletions,
      monthlyIncomes: ctx.monthlyIncomes,
      expenses: ctx.expenses,
      stats: ctx.stats,
    });
  } catch (error) {
    console.error('API Backup POST error:', error);
    return NextResponse.json({ success: false, error: 'Erreur lors de l’importation' }, { status: 500 });
  }
}
