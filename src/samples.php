<?php
declare(strict_types=1);

/**
 * The ten student-created sample meals from Assignment 1. One source of truth
 * for the seed script and for the "Reset sample data" button.
 *
 * @return list<array{name:string,day:string,type:string,cost:int,calories:int,prep:int}>
 */
function sample_meals(): array
{
    return [
        ['name' => 'Anda paratha & chai',   'day' => 'Monday',    'type' => 'Breakfast', 'cost' => 120, 'calories' => 450, 'prep' => 10],
        ['name' => 'Daal chawal',           'day' => 'Monday',    'type' => 'Dinner',    'cost' => 180, 'calories' => 600, 'prep' => 30],
        ['name' => 'Chana chaat',           'day' => 'Tuesday',   'type' => 'Snack',     'cost' => 80,  'calories' => 250, 'prep' => 10],
        ['name' => 'Shared chicken karahi', 'day' => 'Tuesday',   'type' => 'Lunch',     'cost' => 300, 'calories' => 800, 'prep' => 40],
        ['name' => 'Mess biryani',          'day' => 'Wednesday', 'type' => 'Lunch',     'cost' => 250, 'calories' => 750, 'prep' => 0],
        ['name' => 'Oats with banana',      'day' => 'Thursday',  'type' => 'Breakfast', 'cost' => 70,  'calories' => 320, 'prep' => 5],
        ['name' => 'Mix sabzi & roti',      'day' => 'Thursday',  'type' => 'Dinner',    'cost' => 140, 'calories' => 480, 'prep' => 30],
        ['name' => 'Aloo keema & roti',     'day' => 'Friday',    'type' => 'Dinner',    'cost' => 220, 'calories' => 650, 'prep' => 35],
        ['name' => 'Samosa & chai',         'day' => 'Saturday',  'type' => 'Snack',     'cost' => 60,  'calories' => 300, 'prep' => 0],
        ['name' => 'Egg fried rice',        'day' => 'Sunday',    'type' => 'Lunch',     'cost' => 150, 'calories' => 550, 'prep' => 20],
    ];
}
