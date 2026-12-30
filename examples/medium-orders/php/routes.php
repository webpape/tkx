<?php
declare(strict_types=1);

use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/api/orders', [OrderController::class, 'listOrders']);
    Route::get('/api/orders/{id}', [OrderController::class, 'getOrder']);
    Route::post('/api/orders', [OrderController::class, 'createOrder']);
    Route::patch('/api/orders/{id}', [OrderController::class, 'updateOrder']);
    Route::delete('/api/orders/{id}', [OrderController::class, 'deleteOrder']);
});

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/api/customers', [CustomerController::class, 'listCustomers']);
    Route::get('/api/customers/{id}', [CustomerController::class, 'getCustomer']);
    Route::post('/api/customers', [CustomerController::class, 'createCustomer']);
});

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/api/orders/{id}/items', [OrderItemController::class, 'listOrderItems']);
    Route::post('/api/orders/{id}/items', [OrderItemController::class, 'createOrderItem']);
});
