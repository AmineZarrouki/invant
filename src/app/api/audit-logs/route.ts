import { NextResponse } from 'next/server';
import { getAuditLogs, clearAuditLogs, getStorageStatus } from '@/lib/db';

export async function GET() {
  try {
    const auditLogs = await getAuditLogs();
    const storageStatus = getStorageStatus();
    return NextResponse.json({
      success: true,
      auditLogs,
      provider: storageStatus.provider,
      isCloud: storageStatus.isCloud,
    });
  } catch (error) {
    console.error('API AuditLogs GET error:', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors du chargement du journal des transactions' },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    await clearAuditLogs();
    return NextResponse.json({
      success: true,
      auditLogs: [],
    });
  } catch (error) {
    console.error('API AuditLogs DELETE error:', error);
    return NextResponse.json(
      { success: false, error: 'Erreur lors du nettoyage du journal des transactions' },
      { status: 500 }
    );
  }
}
