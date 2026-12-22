<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * Brand Studio: the photo and the few details the ID card and the public
 * digital card need that the employee record did not hold yet. All optional.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            // Path on the private `local` disk, never a URL.
            $table->string('photo_path')->nullable()->after('address');
            // Where the photo sits in a circle: zoom (1 = just covers) and pan in radii.
            $table->json('photo_adjust')->nullable()->after('photo_path');
            $table->string('blood_group', 5)->nullable()->after('photo_path');
            $table->string('emergency_contact_name')->nullable()->after('blood_group');
            $table->string('emergency_contact_phone', 30)->nullable()->after('emergency_contact_name');
            $table->date('id_valid_till')->nullable()->after('emergency_contact_phone');
            // Short readable id for /card/{slug}; never the database id.
            $table->string('card_slug', 60)->nullable()->unique()->after('id_valid_till');
            // Which personal details the public card shows: phone, whatsapp, email.
            $table->json('card_public')->nullable()->after('card_slug');
        });

        // HR makes Brand Studio items for others, as it runs onboarding.
        $hr = DB::table('roles')->where('slug', 'hr')->value('id');

        if ($hr) {
            DB::table('role_permissions')->insertOrIgnore(['role_id' => $hr, 'permission' => 'brand_studio.manage']);
        }
    }

    public function down(): void
    {
        DB::table('role_permissions')->where('permission', 'brand_studio.manage')->delete();
        DB::table('user_permission_overrides')->where('permission', 'brand_studio.manage')->delete();

        Schema::table('employees', function (Blueprint $table) {
            $table->dropUnique(['card_slug']);
            $table->dropColumn(['photo_path', 'photo_adjust', 'blood_group', 'emergency_contact_name', 'emergency_contact_phone', 'id_valid_till', 'card_slug', 'card_public']);
        });
    }
};
