// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
'use strict'
/* !
    region header
    Copyright Torben Sickert (info["~at~"]tsickert.com) 16.12.2012

    License
    -------

    This library written by Torben Sickert stands under a creative commons
    naming 4.0 international license.
    See https://creativecommons.org/licenses/by/4.0/deed.de
    endregion
*/
// region imports
import {describe, expect, test} from '@jest/globals'

import {
    determineValidationState, preventEnterKeyPropagation
} from '../components/TextInput/helper'
import type {
    DefaultProperties, ModelState
} from '../components/TextInput/type'
// endregion
describe('TextInput/helper', () => {
    test('determineValidationState', () => {
        const state: Partial<ModelState> = {}
        const properties = {model: {
            invertedPattern: ['b'],
            maximum: 10,
            maximumLength: 2,
            minimum: 0,
            minimumLength: 1,
            pattern: 'x',
            state,
            value: 'abc'
        }} as unknown as DefaultProperties

        expect(determineValidationState(properties, state))
            .toStrictEqual(true)
        expect(state).toStrictEqual({
            invalid: true,
            invalidInvertedPattern: true,
            invalidMaximum: false,
            invalidMaximumLength: true,
            invalidMinimum: false,
            invalidMinimumLength: false,
            invalidPattern: true,
            invalidRequired: false,
            valid: false
        })
        // Nothing has changed.
        expect(determineValidationState(properties, state))
            .toStrictEqual(false)

        const numberState: Partial<ModelState> = {}
        const numberProperties = {model: {
            maximum: 10, minimum: 5, state: numberState, value: 11
        }} as unknown as DefaultProperties<number>

        expect(determineValidationState(numberProperties, numberState))
            .toStrictEqual(true)
        expect(numberState).toHaveProperty('invalidMaximum', true)
        expect(numberState).toHaveProperty('invalidMinimum', false)

        numberProperties.model.value = 4
        expect(determineValidationState(numberProperties, numberState))
            .toStrictEqual(true)
        expect(numberState).toHaveProperty('invalidMaximum', false)
        expect(numberState).toHaveProperty('invalidMinimum', true)

        // Date and time values are checked against minimum and maximum too.
        const dateState: Partial<ModelState> = {}
        const dateProperties = {model: {
            maximum: '2026-12-31T00:00:00.000Z',
            minimum: Date.parse('2026-01-01T00:00:00.000Z') / 1000,
            state: dateState,
            type: 'date',
            value: '2027-01-01T00:00:00.000Z'
        }} as unknown as DefaultProperties

        expect(determineValidationState(dateProperties, dateState))
            .toStrictEqual(true)
        expect(dateState).toHaveProperty('invalidMaximum', true)
        expect(dateState).toHaveProperty('invalidMinimum', false)

        dateProperties.model.value = '2025-12-31T00:00:00.000Z'
        determineValidationState(dateProperties, dateState)
        expect(dateState).toHaveProperty('invalidMaximum', false)
        expect(dateState).toHaveProperty('invalidMinimum', true)

        dateProperties.model.value = '2026-06-01T00:00:00.000Z'
        determineValidationState(dateProperties, dateState)
        expect(dateState).toHaveProperty('invalid', false)
    })
    test('preventEnterKeyPropagation', () => {
        let numberOfStopPropagationCalls = 0
        /**
         * Creates a mocked keyboard event counting stop propagation calls.
         * @param code - Key code of the event.
         * @returns Mocked event.
         */
        const createEvent = (
            code: string
        ): Parameters<typeof preventEnterKeyPropagation>[0] => ({
            code,
            stopPropagation: () => {
                numberOfStopPropagationCalls += 1
            }
        }) as unknown as Parameters<typeof preventEnterKeyPropagation>[0]

        preventEnterKeyPropagation(createEvent('KeyA'))
        expect(numberOfStopPropagationCalls).toStrictEqual(0)

        preventEnterKeyPropagation(createEvent('Enter'))
        expect(numberOfStopPropagationCalls).toStrictEqual(1)
    })
})
