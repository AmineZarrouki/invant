import { NextResponse } from 'next/server';
import {
  getEquipment,
  getSales,
  getMonthlyIncomes,
  saveEquipmentList,
  saveSalesList,
  syncMonthlyIncomesWithSales,
  computeInventoryStats,
} from '@/lib/db';

export async function GET() {
  try {
    const [equipment, sales] = await Promise.all([getEquipment(), getSales()]);
    const monthlyIncomes = await getMonthlyIncomes(sales);
    const payload = {
      version: '1.1',
      exportedAt: new Date().toISOString(),
      equipment,
      sales,
      monthlyIncomes,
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
      return NextResponse.json({ success: false, error: 'Format JSON invalide: equipment manquant' }, { status: 400 });
    }

    await saveEquipmentList(data.equipment);
    if (Array.isArray(data.sales)) {
      await saveSalesList(data.sales);
    }

    const [equipment, sales] = await Promise.all([getEquipment(), getSales()]);
    const monthlyIncomes = Array.isArray(data.monthlyIncomes)
      ? await syncMonthlyIncomesWithSales(sales, data.monthlyIncomes)
      : await getMonthlyIncomes(sales);
    const stats = computeInventoryStats(equipment, sales, [], monthlyIncomes);

    return NextResponse.json({ success: true, equipment, sales, monthlyIncomes, stats });
  } catch (error) {
    console.error('API Backup POST error:', error);
    return NextResponse.json({ success: false, error: 'Erreur lors de l’importation' }, { status: 500 });
  }
}
