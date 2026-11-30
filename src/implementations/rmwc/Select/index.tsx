// -*- coding: utf-8 -*-
/** @module Select */
'use strict'
/* !
    region header
    [Project page](https://tsickert.com/react-material-input)

    Copyright Torben Sickert (info["~at~"]tsickert.com) 16.12.2012

    License
    -------

    This library written by Torben Sickert stands under a creative commons
    naming 4.0 international license.
    See https://creativecommons.org/licenses/by/4.0/deed.de
    endregion
*/
// region imports
import type {ForwardedRef, ReactElement} from 'react'

import type {MDCSelectFoundation} from '@material/select'
import type {OptionsType} from '@rmwc/select'

import type {InputReference, SelectProperties} from '../../type'

import {forwardRef, memo as memoize, useImperativeHandle} from 'react'
import {useMemorizedValue, useReferenceState} from 'react-generic-tools'

import {Select as RMWCSelect} from '@rmwc/select'
// endregion
/**
 * Select component wrapping the material select implementation.
 * @param properties - Component properties.
 * @param reference - Mutable reference to expose base, foundation and input
 * nodes.
 * @returns React element.
 */
export const SelectInner = function<Type = unknown>(
    properties: SelectProperties<Type>,
    reference?: ForwardedRef<InputReference>
): ReactElement {
    const [baseReference, setBaseReference] =
        useReferenceState<HTMLSelectElement | null>(null)
    const [foundationReference, setFoundationReference] =
        useReferenceState<MDCSelectFoundation | null>(null)
    const [inputReference, setInputReference] =
        useReferenceState<HTMLSelectElement | null>(null)

    useImperativeHandle(
        reference,
        () => ({
            base: baseReference,
            foundation: foundationReference,
            input: inputReference
        }),
        [baseReference, foundationReference, inputReference]
    )

    return <RMWCSelect
        disabled={properties.disabled}
        invalid={properties.invalid}

        rootProps={useMemorizedValue(
            {
                name: properties.name,
                onClick: properties.onClick,
                ...properties.domNodeProperties
            },
            properties.name,
            properties.onClick,
            properties.domNodeProperties
        )}

        enhanced

        ref={setBaseReference}
        foundationRef={setFoundationReference}
        inputRef={setInputReference}

        onChange={properties.onChange}
        onKeyDown={properties.onKeyDown}

        options={properties.options as OptionsType}

        value={String(properties.value)}

        label={properties.label as string}

        {...properties.componentProperties}
    />
}
export const Select = memoize(forwardRef(SelectInner)) as typeof SelectInner

export default Select
